package main

import (
	"embed"
	"fmt"
	webview "github.com/jchv/go-webview2"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"
)

//go:embed index.html
var ui []byte

//go:embed static
var assets embed.FS

var origin = "https://vynora.invalid"

func main() {
	runtime.LockOSThread()
	ln, e := net.Listen("tcp", "127.0.0.1:0")
	if e != nil {
		panic(e)
	}
	defer ln.Close()
	host := ln.Addr().String()
	client := &http.Client{Timeout: 19 * time.Second}
	server := &http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host {
			http.Error(w, "Invalid host", 403)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Frame-Options", "DENY")
		if r.Method == "GET" && len(r.URL.Path) > 8 && r.URL.Path[:8] == "/static/" {
			data, err := assets.ReadFile(r.URL.Path[1:])
			if err != nil {
				http.NotFound(w, r)
				return
			}
			switch filepath.Ext(r.URL.Path) {
			case ".js":
				w.Header().Set("Content-Type", "application/javascript")
			case ".wasm":
				w.Header().Set("Content-Type", "application/wasm")
			}
			w.Write(data)
			return
		}
		if r.Method == "POST" && r.Header.Get("Origin") == "http://"+host && r.URL.Path == "/save" && r.Header.Get("Content-Type") == "video/webm" {
			home, _ := os.UserHomeDir()
			dir := filepath.Join(home, "Videos", "Vynora")
			os.MkdirAll(dir, 0700)
			file, err := os.CreateTemp(dir, "Vynora-*.webm")
			if err != nil {
				http.Error(w, "Save failed", 500)
				return
			}
			_, err = io.Copy(file, http.MaxBytesReader(w, r.Body, 1<<30))
			ce := file.Close()
			if err != nil || ce != nil {
				os.Remove(file.Name())
				http.Error(w, "Save failed", 500)
				return
			}
			fmt.Fprint(w, file.Name())
			return
		}
		if r.Method == "GET" && r.URL.Path == "/" {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Write([]byte(strings.ReplaceAll(string(ui), "https://vynora.invalid", origin)))
			return
		}
		if r.Method != "POST" || (r.URL.Path != "/api/meet" && r.URL.Path != "/api/session") || r.Header.Get("Origin") != "http://"+host || r.Header.Get("Content-Type") != "application/json" {
			http.Error(w, "Invalid request", 403)
			return
		}
		res, err := client.Post(origin+r.URL.Path, "application/json", io.LimitReader(r.Body, 1900000))
		if err != nil {
			http.Error(w, "Offline", 503)
			return
		}
		defer res.Body.Close()
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(res.StatusCode)
		io.Copy(w, res.Body)
	})}
	go server.Serve(ln)
	dir, _ := os.UserCacheDir()
	w := webview.NewWithOptions(webview.WebViewOptions{DataPath: filepath.Join(dir, "Vynora"), AutoFocus: true, WindowOptions: webview.WindowOptions{Title: "Vynora", Width: 1150, Height: 780, Center: true}})
	if w == nil {
		return
	}
	defer w.Destroy()
	// The WebView uses a new loopback port at launch, so persist contacts outside origin storage.
	contactPath := filepath.Join(dir, "Vynora", "contacts.json")
	w.Bind("readVynoraContacts", func() string {
		data, err := os.ReadFile(contactPath)
		if err != nil {
			return ""
		}
		return string(data)
	})
	w.Bind("saveVynoraContacts", func(data string) error {
		if len(data) > 48000 {
			return fmt.Errorf("contacts too large")
		}
		if err := os.MkdirAll(filepath.Dir(contactPath), 0700); err != nil {
			return err
		}
		return os.WriteFile(contactPath, []byte(data), 0600)
	})
	w.Bind("openCalendar", func(dest string) error {
		u, err := url.Parse(dest)
		if err != nil || u.Scheme != "https" || u.Host != "calendar.google.com" || u.User != nil || u.Path != "/calendar/render" || len(dest) > 4096 {
			return fmt.Errorf("invalid calendar link")
		}
		return exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", u.String()).Run()
	})
	w.Bind("openVynoraShare", func(target, room string) error {
		if !regexp.MustCompile("^[a-f0-9-]{36}$").MatchString(room) {
			return fmt.Errorf("invalid room")
		}
		link := origin + "/#join=" + room
		title := "Join my Vynora meeting"
		var dest string
		switch target {
		case "wa":
			dest = "https://wa.me/?text=" + url.QueryEscape(title+" "+link)
		case "tg":
			dest = "https://t.me/share/url?url=" + url.QueryEscape(link) + "&text=" + url.QueryEscape(title)
		default:
			return fmt.Errorf("unknown destination")
		}
		return exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", dest).Run()
	})
	w.Navigate("http://" + host + "/")
	w.Run()
}
