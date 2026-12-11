"""Inspect the actual APK, including every ELF LOAD page alignment, without a simulator."""
import argparse,hashlib,json,re,struct,zipfile
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('apk',type=Path);p.add_argument('--report',type=Path);args=p.parse_args()
root=Path(__file__).resolve().parents[1]
with zipfile.ZipFile(args.apk) as archive:
    assert archive.testzip() is None
    names=archive.namelist();assert 'classes.dex' in names and 'AndroidManifest.xml' in names
    for path in ['assets/mobile/home.js','assets/mobile/android-bridge.js','assets/mobile/generic.js','assets/game/room-runtime.js','assets/tycoon/app.mjs','assets/tycoon/original-table.mjs','assets/host.js','assets/chat-shell/index.html','assets/chat-shell/js/ui_boot.js','assets/chat-shell/js/ui.js']:
        assert path in names,path
    assert archive.read('assets/tycoon/app.mjs')==(root/'games/tycoon/app.mjs').read_bytes()
    assert archive.read('assets/tycoon/original-table.mjs')==(root/'games/tycoon/original-table.mjs').read_bytes()
    assert archive.read('assets/host.js')==(root/'ios/WebAssets/host.js').read_bytes()
    chat_index=archive.read('assets/chat-shell/index.html').decode('utf-8')
    assert '<head>' in chat_index,'assets/chat-shell/index.html missing literal <head>'
    assert 'assets/chat-shell/RULES.md' not in names,'RULES.md must not be packaged'
    for name in ['bridge.js','kv-cache.js','identity.js','message-ops.js','contact-repair.js','session-ops.js','kb-memory-core.js','stickers-core.js','gal-state.js','roundtable-pool.js','group-tts.js']:
        apk_bytes=archive.read('assets/chat-shell/adapter/'+name)
        assert apk_bytes==(root/'chat-adapter'/name).read_bytes(),'adapter mismatch: '+name
        apk_text=apk_bytes.decode('utf-8')
        assert '../../chat-adapter' not in apk_text and 'GPL-3.0' not in apk_text,'invalid adapter content: '+name
    for name in ['player.mjs','skeleton.mjs']:
        apk_bytes=archive.read('assets/chat-shell/stage2d/'+name)
        assert apk_bytes==(root/'web/stage2d'/name).read_bytes(),'stage2d mismatch: '+name
        assert '../../web/stage2d' not in apk_bytes.decode('utf-8'),'invalid stage2d shim: '+name
    chat_shell_entries=[n for n in names if n.startswith('assets/chat-shell/')]
    chat_shell_bytes=sum(len(archive.read(n)) for n in chat_shell_entries)
    libraries={};required={'libqiban_g2p.so','libonnxruntime.so','libonnxruntime4j_jni.so'}
    for name in names:
        if not name.endswith('.so'):continue
        assert name.startswith('lib/arm64-v8a/'),name
        data=archive.read(name);assert data[:5]==b'\x7fELF\x02',name
        offset=struct.unpack_from('<Q',data,32)[0];size,count=struct.unpack_from('<HH',data,54);align=[]
        for i in range(count):
            position=offset+i*size;kind=struct.unpack_from('<I',data,position)[0]
            if kind==1:
                alignment=struct.unpack_from('<Q',data,position+48)[0];assert alignment>=16384,(name,alignment);align.append(alignment)
        assert align,name;libraries[name]={'sha256':hashlib.sha256(data).hexdigest(),'loadAlignment':min(align)};required.discard(name.rsplit('/',1)[-1])
    assert not required,required
    assert not any(n.endswith(('.qvoice','.qcards','.qchat','.snowbreak','.p12','.jks')) for n in names)
report={'apk':args.apk.name,'bytes':args.apk.stat().st_size,'sha256':hashlib.sha256(args.apk.read_bytes()).hexdigest(),'abi':'arm64-v8a','minimumAndroid':'11 / API 30','sharedOriginalTable':True,'sharedSnowbreakRenderer':True,'builtInChatShell':True,'chatShellFiles':len(chat_shell_entries),'chatShellBytes':chat_shell_bytes,'nativeLibraries':libraries,'speakerModelsAndGameArtIncluded':False,'publicPerceptionModelIncluded':True,'physicalDeviceVerified':False,'uuRoutingVerified':False}
if args.report:args.report.write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False))
