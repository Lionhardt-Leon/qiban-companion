"""Focused new-feature check: production Android archive/parser, JVM host and optional Swift peer."""
import argparse,hashlib,json,os,re,shutil,subprocess,sys,tempfile,time,urllib.request
from pathlib import Path
root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser();parser.add_argument('--with-swift',action='store_true');parser.add_argument('--java-home',type=Path);args=parser.parse_args()
ext='.exe' if os.name=='nt' else ''
java=str(args.java_home/'bin'/f'java{ext}') if args.java_home else shutil.which('java')
javac=str(args.java_home/'bin'/f'javac{ext}') if args.java_home else shutil.which('javac')
assert java and javac, 'java/javac not found'
node_bin=shutil.which('node')
if not node_bin:
    cand=root/'research/card-game-node-runtime'/f'node{ext}'
    if cand.is_file():
        node_bin=str(cand)
assert node_bin, 'node executable not found'
work=root/'research/mobile-native-check';work.mkdir(exist_ok=True,parents=True)
deps={
 'rhino.jar':('https://repo.maven.apache.org/maven2/org/mozilla/rhino/1.9.1/rhino-1.9.1.jar','12dbb224cea124a5d32968722e8eb161c967bf15f3c9a795d1b05592b1147975'),
 'android-json.jar':('https://repo.maven.apache.org/maven2/com/vaadin/external/google/android-json/0.0.20131108.vaadin1/android-json-0.0.20131108.vaadin1.jar','dfb7bae2f404cfe0b72b4d23944698cb716b7665171812a0a4d0f5926c0fac79')}
for name,(url,digest) in deps.items():
    path=work/name
    if not path.exists():
        for attempt in range(5):
            try:
                req=urllib.request.Request(url,headers={'User-Agent':'qiban-ci/1.0'})
                with urllib.request.urlopen(req,timeout=30) as resp:path.write_bytes(resp.read())
                break
            except Exception:
                if attempt==4:raise
                time.sleep(2*(attempt+1))
    assert hashlib.sha256(path.read_bytes()).hexdigest()==digest
classes=work/'classes'
shutil.rmtree(classes,ignore_errors=True)
classes.mkdir(exist_ok=True)
package=root/'android/app/src/main/java/com/qiban/companion';cp=os.pathsep.join(str(work/name) for name in deps)
subprocess.run([javac,'-encoding','UTF-8','--release','17','-cp',cp,'-d',str(classes),*[str(package/name) for name in ['RoomEngine.java','PhoneRooms.java','ArchiveStore.java','FilesSupport.java','SpokenDialogue.java','PersonaPrompt.java','IOSPromptText.java','DialogueDecision.java']],str(root/'tools/mobile-probe/NativeProbe.java'),str(root/'tools/mobile-probe/NativePromptProbe.java')],check=True)
subprocess.run([java,'-cp',str(classes)+os.pathsep+cp,'com.qiban.companion.NativePromptProbe'],check=True)
sample=(root/'tools/tts-native/speech-dialogue-cases.swift').read_text(encoding='utf-8');legacy,explicit=sample.split('let explicitExamples:')
def extract(s):
    string=r'"(?:\\.|[^"\\])*"'
    return [[json.loads(a),json.loads(b)] for a,b in re.findall(r'^\s*\(('+string+'),('+string+r')\),?\s*$',s,re.M)]
cases={'legacy':extract(legacy),'explicit':extract(explicit)};cases['legacy'] += [['（'*1000+'她说：“你好。”',''],['“'*10000,'']]
assert sum(map(len,cases.values()))==45,[(k,len(v)) for k,v in cases.items()]
config={'java':[java,'-cp',str(classes)+os.pathsep+cp,'com.qiban.companion.NativeProbe',str(root/'android/app/src/main/assets/game/room-runtime.js')],'cases':cases}
if args.with_swift:
    assert sys.platform=='darwin','The actual Swift Network/JavaScriptCore peer requires macOS'
    swift=work/'swift-peer';subprocess.run(['swiftc','-swift-version','5','-parse-as-library','-o',str(swift),'-framework','Network','-framework','JavaScriptCore','-framework','Security',str(root/'ios/Sources/PhoneCardRooms.swift'),str(root/'tools/mobile-probe/SwiftProbe.swift')],check=True)
    config['swift']=[str(swift),str(root/'games/tycoon/native-runtime.js')]
path=work/'config.json';path.write_text(json.dumps(config),encoding='utf-8')
subprocess.run([node_bin,str(root/'tools/check-mobile-interop.mjs'),str(path)],check=True,cwd=root)
