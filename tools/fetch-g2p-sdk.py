"""Fetch the verified code-only iOS SDK, or rebuild it from pinned public source."""
from pathlib import Path
import concurrent.futures, hashlib, io, json, os, platform, runpy, shutil, subprocess, sys, tarfile, tempfile, urllib.error, urllib.parse, urllib.request, uuid, zipfile

root=Path(__file__).resolve().parents[1];generated=root/'ios/Generated';target=generated/'QibanG2P.xcframework'
GSV_COMMIT = '384a2f995c48ef1903373ac8814569a8925779ba'
G2P_DEPS = {
    'cpp-pinyin': 'fbaefc65818ed27c23c67678498f677b01c5097c',
    'cppjieba': '16a3ec1adcbddfe9c24206fdbc934b440b5cda9',
    'SRELL': '3cd3f74357a8ecdd82f21eb9bad9ae399961e0c1',
    'utfcpp': '70795627871251f6c57f952e667303a2381c2fc5',
    'fmt': 'f10b6dd8166d1b49e1b2e7511ceae063bb24edf7',
    'json': 'fbec662afab55019654e471b65a846a47a696722',
}
BOOST_SHA256 = '3621533e820dcab1e8012afd583c0c73cf0f77694952b81352bf38c1488f9cb4'


def download_zip_strip_root(url, dest):
    if dest.exists() and any(dest.iterdir()):
        return
    raw = urllib.request.urlopen(url, timeout=90).read()
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        assert archive.testzip() is None
        for member in archive.infolist():
            parts = Path(member.filename).parts[1:]
            if not parts:
                continue
            out_path = (dest / Path(*parts)).resolve()
            assert dest.resolve() in out_path.parents
            if member.is_dir():
                out_path.mkdir(parents=True, exist_ok=True)
            else:
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_bytes(archive.read(member))


def resolve_boost_headers(work):
    candidates = [
        Path('/usr/local/include'),
        Path('/usr/local/opt/boost/include'),
        Path('/opt/homebrew/include'),
        Path('/opt/homebrew/opt/boost/include'),
    ]
    for candidate in candidates:
        if (candidate / 'boost').is_dir():
            return candidate
    boost_root = work / 'boost_1_88_0'
    if (boost_root / 'boost').is_dir():
        return boost_root
    url = 'https://archives.boost.io/release/1.88.0/source/boost_1_88_0.tar.gz'
    raw = urllib.request.urlopen(url, timeout=120).read()
    assert hashlib.sha256(raw).hexdigest() == BOOST_SHA256
    with tarfile.open(fileobj=io.BytesIO(raw), mode='r:gz') as archive:
        header_members = [
            m for m in archive.getmembers()
            if m.name == 'boost_1_88_0/boost' or m.name.startswith('boost_1_88_0/boost/')
        ]
        archive.extractall(work, members=header_members, filter='data')
    assert (boost_root / 'boost').is_dir()
    return boost_root


def ensure_simulator_x86_64_slice():
    if platform.machine() != 'x86_64':
        return
    if os.environ.get('RUN_TESTS', '').strip().lower() != 'true':
        return
    sim_libs = list(target.glob('ios-*simulator/*.a'))
    assert sim_libs, f'Missing simulator library in {target}'
    sim_lib = sim_libs[0]
    archs = subprocess.check_output(['xcrun', 'lipo', '-archs', str(sim_lib)], text=True).split()
    if 'x86_64' in archs:
        print('QibanG2P simulator library already includes x86_64 slice')
        return
    print('Adding x86_64 simulator slice to QibanG2P.xcframework for Intel XCTest runner...')
    work = Path(tempfile.mkdtemp(prefix='qiban-g2p-x86-'))
    try:
        source = work / 'source'
        deps = work / 'deps'
        deps.mkdir(parents=True, exist_ok=True)
        download_jobs = [
            ('https://codeload.github.com/GPT-SoVITS-Devel/GPT-SoVITS-cpp/zip/' + GSV_COMMIT, source),
            *[
                ('https://codeload.github.com/CppModules/' + name + '/zip/' + rev, deps / name)
                for name, rev in G2P_DEPS.items()
            ],
        ]
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(lambda item: download_zip_strip_root(item[0], item[1]), download_jobs))
        boost = resolve_boost_headers(work)
        native = root / 'tools/tts-native'
        patcher = runpy.run_path(str(native / 'patch_frontend.py'))
        patcher['patch'](source, deps)
        patcher['patch_package_text'](source)
        build_dir = work / 'sim-x86_64'
        subprocess.run([
            'cmake', '-S', str(native), '-B', str(build_dir), '-G', 'Xcode',
            '-DCMAKE_BUILD_TYPE=Release',
            '-DCMAKE_POLICY_VERSION_MINIMUM=3.5',
            '-DGSV=' + str(source),
            '-DDEPS=' + str(deps),
            '-DBOOST_HEADERS=' + str(boost),
            '-DCMAKE_SYSTEM_NAME=iOS',
            '-DCMAKE_OSX_SYSROOT=iphonesimulator',
            '-DCMAKE_OSX_ARCHITECTURES=x86_64',
            '-DCMAKE_OSX_DEPLOYMENT_TARGET=16.0',
            '-DCMAKE_XCODE_ATTRIBUTE_CODE_SIGNING_ALLOWED=NO',
        ], check=True)
        subprocess.run([
            'cmake', '--build', str(build_dir), '--target', 'QibanG2P',
            '--config', 'Release', '-j', '4', '--', 'CODE_SIGNING_ALLOWED=NO',
        ], check=True)
        wanted = {'libQibanG2P.a', 'libcpp-pinyin.a', 'libopenjtalk.a', 'libhts_engine_API.a'}
        archives = [str(p) for p in build_dir.rglob('*.a') if p.name in wanted]
        assert len(archives) == 4, archives
        x86_lib = work / 'libQibanG2P-simulator-x86_64.a'
        subprocess.run(['xcrun', 'libtool', '-static', '-o', str(x86_lib), *archives], check=True)
        fat_sim_lib = work / 'libQibanG2P-simulator.a'
        subprocess.run(['xcrun', 'lipo', '-create', str(sim_lib), str(x86_lib), '-output', str(fat_sim_lib)], check=True)
        device_libs = list(target.glob('ios-arm64/*.a'))
        assert device_libs, f'Missing device library in {target}'
        device_lib = device_libs[0]
        headers_dir = device_lib.parent / 'Headers'
        assert headers_dir.is_dir(), f'Missing Headers directory at {headers_dir}'
        rebuilt = work / 'QibanG2P.xcframework'
        subprocess.run([
            'xcodebuild', '-create-xcframework',
            '-library', str(device_lib), '-headers', str(headers_dir),
            '-library', str(fat_sim_lib), '-headers', str(headers_dir),
            '-output', str(rebuilt),
        ], check=True)
        for meta_name in ('THIRD-PARTY-NOTICES.txt', 'BUILD-INFO.json'):
            meta_src = target / meta_name
            if meta_src.is_file():
                shutil.copyfile(meta_src, rebuilt / meta_name)
        backup = generated / ('QibanG2P-arm64only-' + uuid.uuid4().hex + '.xcframework')
        target.rename(backup)
        shutil.move(str(rebuilt), str(target))
        shutil.rmtree(backup, ignore_errors=True)
        print('QibanG2P.xcframework updated with fat arm64+x86_64 simulator slice')
    finally:
        shutil.rmtree(work, ignore_errors=True)


def notices():
    parts=[(target/'THIRD-PARTY-NOTICES.txt').read_text(encoding='utf-8')]
    urls=[
        'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.24.2/LICENSE',
        'https://raw.githubusercontent.com/Dnado/onnxruntime-swift-package-manager/1.24.2/LICENSE',
    ]
    license_text=None
    for url in urls:
        try:
            with urllib.request.urlopen(url,timeout=60) as response:
                license_text=response.read().decode('utf-8')
                break
        except urllib.error.URLError:
            continue
    if license_text is None:
        raise RuntimeError('Failed to fetch Microsoft ONNX Runtime 1.24.2 LICENSE')
    parts.append('\nMicrosoft ONNX Runtime 1.24.2 / LICENSE\n'+license_text)
    (generated/'SPEECH-LICENSES.txt').write_text('\n\n'.join(parts),encoding='utf-8')
if target.exists():
    metadata=target/'BUILD-INFO.json'
    if metadata.exists() and json.loads(metadata.read_text(encoding='utf-8')).get('safetyRevision')==3:
        ensure_simulator_x86_64_slice()
        notices()
        print('Using verified safety-revision-3 QibanG2P SDK')
        raise SystemExit(0)
    stale=generated/('QibanG2P-obsolete-'+uuid.uuid4().hex+'.xcframework')
    assert target.resolve().parent==generated.resolve() and stale.resolve().parent==generated.resolve()
    target.rename(stale)
generated.mkdir(exist_ok=True,parents=True)
class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        result=super().redirect_request(req,fp,code,msg,headers,newurl)
        if result and urllib.parse.urlsplit(newurl).netloc!='api.github.com':result.remove_header('Authorization')
        return result
try:
    token=os.environ.get('GH_TOKEN','');headers={'Accept':'application/octet-stream','User-Agent':'Qiban-native-speech-build'}
    if token:headers['Authorization']='Bearer '+token
    request=urllib.request.Request('https://api.github.com/repos/Lionhardt-Leon/qiban-companion/releases/assets/747179675',headers=headers)
    with urllib.request.build_opener(SafeRedirect).open(request,timeout=60) as response:raw=response.read(20*1024*1024+1)
    assert len(raw)<=20*1024*1024 and hashlib.sha256(raw).hexdigest()=='b53d31eb2853b9c40b8f0fcdea70514a00d396f19be4ddf38be8820dd9a26d1c'
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        assert archive.testzip() is None and sum(x.file_size for x in archive.infolist())<100*1024*1024
        assert 'QibanG2P.xcframework/BUILD-INFO.json' in archive.namelist()
        metadata=json.loads(archive.read('QibanG2P.xcframework/BUILD-INFO.json'))
        assert metadata.get('safetyRevision')==3 and metadata.get('source')=='384a2f995c48ef1903373ac8814569a8925779ba'
        for item in archive.infolist():
            destination=(generated/item.filename).resolve();assert generated.resolve() in destination.parents
            if item.is_dir():destination.mkdir(exist_ok=True,parents=True)
            else:destination.parent.mkdir(exist_ok=True,parents=True);destination.write_bytes(archive.read(item))
    assert (target/'Info.plist').exists() and json.loads((target/'BUILD-INFO.json').read_text(encoding='utf-8'))['safetyRevision']==3
    print('Verified safety-revision-3 QibanG2P SDK downloaded; no speaker models included')
except (urllib.error.URLError,AssertionError,zipfile.BadZipFile):
    # A fork or local checkout cannot read the author's draft release.
    # Building from the same pinned public code requires no account or voice data.
    work=Path(tempfile.mkdtemp(prefix='qiban-g2p-'))
    subprocess.run([sys.executable,str(root/'tools/probe-tts-ios.py'),'--work',str(work/'build'),'--output',str(work/'output')],check=True)
    shutil.copytree(work/'output/QibanG2P.xcframework',target)
ensure_simulator_x86_64_slice()
notices()
