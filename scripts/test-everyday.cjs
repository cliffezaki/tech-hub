/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS harness for transpiled TypeScript */
const assert=require("node:assert/strict")
const fs=require("node:fs")
const vm=require("node:vm")
const ts=require("typescript")
const sample=require("../sample.json")
const records=new Map()
const storage={
    RecordConflict:class extends Error {},
    platformReady:()=>true,
    getRecord:async(c,id)=>records.get(c+id),
    claim:async(c,id,value)=>{if(records.has(c+id))return false;records.set(c+id,value);return true},
    saveRecord:async(c,id,value)=>records.set(c+id,value),
    deleteRecord:async(c,id)=>records.delete(c+id),
    replaceRecord:async(c,id,old,next)=>{
        assert.equal(records.get(c+id).recordVersion,old.recordVersion,"Stale editorial change")
        const current={...next,recordVersion:old.recordVersion+1}
        records.set(c+id,current)
        return current
    }
}
function load(file,imports){
    const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
    const mod={exports:{}}
    vm.runInThisContext("(function(require,module,exports){"+code+"\n})")(name=>Object.hasOwn(imports,name)?imports[name]:require(name),mod,mod.exports)
    return mod.exports
}
;(async()=>{
    const auth=await import("../lib/everyday-auth.mjs")
    const rich=load("lib/rich-content.ts",{})
    const copy=load("lib/everyday-copy.ts",{"@/lib/rich-content":rich})
    const lib=load("lib/everyday.ts",{"server-only":{},"@/sample.json":sample,"@/lib/platform-store":storage,"@/lib/everyday-copy":copy,"@/lib/rich-content":rich})
    assert.equal(copy.withoutLongDashes("Battery life — what changes at 10–20 degrees"), "Battery life, what changes at 10 to 20 degrees")
    const working=lib.validateWorkingDraft({...lib.blankEverydayStory,title:"An unfinished draft — by hand"})
    assert.equal(working.title,"An unfinished draft, by hand")
    assert.throws(()=>lib.validate(working),"Incomplete drafts cannot be published")
    const revalidated=[]
    const jobs=load("lib/publishing-job.ts",{"server-only":{},"@/lib/platform-store":storage})
    let masterPaused=false
    const route=load("app/api/everyday-explained/route.ts",{"next/cache":{revalidatePath(p){revalidated.push(p)}},
        "@/lib/automation":{readJob:async()=>({paused:(await lib.desk()).paused})},"@/lib/everyday-copy":copy,"@/lib/ai-writing":{aiWritingPaused:async()=>masterPaused},"@/lib/accounts":{authorized:async()=>false},"@/lib/api":{requireAdmin:async()=>new Response(null,{status:403}),PRIVATE_RESPONSE_HEADERS:{}},
        "@/lib/platform-store":storage,"@/lib/site":{},"@/lib/publishing-job":jobs,"@/lib/everyday-auth.mjs":auth,"@/lib/everyday":lib})
    process.env.ADMIN_SESSION_SECRET="local-test-only"
    async function post(input,signed=true){
        const body=JSON.stringify(input)
        return route.POST(new Request("https://example.test/api/everyday-explained",{method:"POST",body,headers:signed?auth.headers(process.env.ADMIN_SESSION_SECRET,body):{}}))
    }
    const initial=await lib.desk()
    await lib.change(initial,{...initial,lastDay:"2000-01-01"})
    assert.equal((await post({action:"start",mode:"daily"},false)).status,403)
    masterPaused=true
    for(const mode of ["daily","draft"]){
        const result=await (await post({action:"start",mode})).json()
        assert.equal(result.skip,true,"The master switch must block new AI writing in both modes")
    }
    masterPaused=false
    const start=await (await post({action:"start",mode:"daily"})).json()
    assert.equal((await (await post({action:"start",mode:"daily"})).json()).skip,true)
    const newStory={...sample,slug:"second-edition",title:"Test edition — no long dash"}
    const finish={action:"finish",mode:"daily",...start,story:newStory}
    assert.equal((await post({...finish,story:{...newStory,paragraphs:["short"]}})).status,400)
    assert.equal((await lib.desk()).active,sample.slug)
    assert.equal((await post(finish)).status,200)
    assert(revalidated.includes("/"),"Homepage must be revalidated after publishing Everyday Explained")
    assert(revalidated.includes("/how-stuff-works"),"How Stuff Works must be revalidated")
    const current=await lib.desk()
    assert.equal(current.active,newStory.slug)
    assert.equal((await lib.readStory(current.editions[0])).title,"Test edition, no long dash")
    assert.equal((await lib.readStory(current.editions[1])).slug,sample.slug)
    assert.equal((await post(finish)).status,409)
    assert.equal((await lib.desk()).editions.length,2)
    await lib.change(current,{...current,lastDay:"2000-01-01",paused:true})
    assert.equal((await (await post({action:"start",mode:"daily"})).json()).skip,true)
    const paused=await lib.desk()
    await lib.change(paused,{...paused,paused:false,pinUntil:"2099-01-01"})
    assert.equal((await (await post({action:"start",mode:"daily"})).json()).skip,true)
    assert.equal((await lib.readerEditions()).length,2)
    // Failed daily run releases the day lock so a retry can succeed.
    const latestDesk=await lib.desk()
    await lib.change(latestDesk,{...latestDesk,lastDay:"2000-01-01",paused:false,pinUntil:""})

    const retryStart=await (await post({action:"start",mode:"daily"})).json()
    assert.equal(retryStart.skip,undefined)
    assert.equal((await post({action:"failed",mode:"daily",token:retryStart.token,reason:"Transient error"})).status,200)
    const afterFailStart=await (await post({action:"start",mode:"daily"})).json()
    assert.equal(afterFailStart.skip,undefined,"Daily lock should be released after failure")
    console.log("PASS: authorization, duplicate job, validation failure, rotation, archive, homepage revalidation, failure lock release, stale completion, pause, pin, reading-list catalog.")
})().catch(e=>{console.error(e);process.exitCode=1})
