import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import {newQuickJSWASMModuleFromVariant} from 'quickjs-emscripten-core'
self.onmessage=async({data})=>{
  try{
    const js=await newQuickJSWASMModuleFromVariant(variant)
    const vm=js.newContext()
    vm.runtime.setMemoryLimit(16*1024*1024)
    vm.runtime.setMaxStackSize(256*1024)
    const until=Date.now()+1500
    vm.runtime.setInterruptHandler(()=>Date.now()>until)
    // No DOM, Node, network, credentials or host callbacks in the guest.
    const r=vm.evalCode('const lines=[];const console={log:(...xs)=>lines.push(xs.join(" "))};\n'+data.slice(0,8000)+'\n;lines.join("\\n").slice(0,8000)')
    const obj=r.error||r.value
    self.postMessage(vm.getString(obj).slice(0,8000)||'Finished. Use console.log for output.')
    obj.dispose()
    vm.dispose()
  }catch{self.postMessage('Execution stopped. Check code or memory usage.')}
}
