"""Build shared-base 4-character GPT-SoVITS voice packages (schema qiban-offline-voice/2).

Produces two non-ZIP64 (<2 GiB) coexisting packs that share ONE bert.onnx & resources/ each:
  1. dist/Snowbreak-AllChars-ZH-Shared-v2.qvoice (~1.78 GiB): Enya + Fenny + Katya + Cherno (ZH 32kHz)
  2. dist/Snowbreak-AllChars-JA-Shared-v2.qvoice (~1.78 GiB): Enya + Fenny + Katya + Cherno (JA 32kHz)

At runtime on iOS/Android, both packs coexist in OfflineVoices/packs/ and share ONE single
368 MB bert.onnx session in RAM (SharedBertSessionCache), enabling true 3-way simultaneous
high-fidelity group voice calls with both Chinese and Japanese preserved!
"""
import argparse
import hashlib
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
EMOTIONS = ('neutral', 'happy', 'shy', 'angry', 'sad', 'tease')

SOURCES = [
    ('enya', '恩雅', DIST / 'Enya-ZH-JA-Offline-v1.qvoice'),
    ('fenny', '芬妮', DIST / 'Fenny-ZH-JA-Offline-v1.qvoice'),
    ('katya', '凯茜娅', DIST / 'Katya-ZH-JA-Offline-v1.qvoice'),
    ('cherno', '琴诺', DIST / 'Cherno-ZH-JA-Offline-v1.qvoice'),
]

def sha256_file(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        while b := f.read(2 * 1024 * 1024): h.update(b)
    return h.hexdigest()

def build_lang_pack(target_lang: str, out_qvoice: pathlib.Path, out_meta: pathlib.Path, refs_dir: pathlib.Path | None = None):
    lang_label = '中文' if target_lang == 'zh' else '日语'
    print(f'=== Building {out_qvoice.name} ({lang_label} 4-char shared pack) ===')
    for cid, cname, zp in SOURCES:
        assert zp.is_file(), f'Missing source pack for {cname}: {zp}'

    entries: list[tuple[pathlib.Path | None, str, str]] = []
    files_index: dict[str, dict] = {}
    voices_list: list[dict] = []

    with zipfile.ZipFile(SOURCES[0][2], 'r') as z0:
        m0 = json.loads(z0.read('manifest.json'))
        frontend_rev = m0['frontendRevision']
        for path, meta in sorted(m0['files'].items()):
            if path.startswith('shared/') or path.startswith('resources/'):
                entries.append((SOURCES[0][2], path, path))
                files_index[path] = meta

    for cid, cname, zp in SOURCES:
        with zipfile.ZipFile(zp, 'r') as z:
            m = json.loads(z.read('manifest.json'))
            assert m['frontendRevision'] == frontend_rev, f'Frontend mismatch in {zp}'
            for v in m['voices']:
                if v['language'] != target_lang:
                    continue
                old_dir = v['directory']
                new_dir = f'voices/{cid}_{target_lang}'
                new_id = f'{cid}_{target_lang}'
                voices_list.append({
                    'id': new_id,
                    'title': f'{cname} · {lang_label}（32kHz精调）',
                    'language': target_lang,
                    'directory': new_dir,
                })
                prefix = old_dir + '/'
                for path, meta in sorted(m['files'].items()):
                    if path.startswith(prefix):
                        dst = new_dir + '/' + path[len(prefix):]
                        entries.append((zp, path, dst))
                        files_index[dst] = meta
                # Optional multi-emotion reference clips: voices/<char>/refs/{emotion}.wav + .txt (+ optional .prompt_semantic.bin)
                char_refs = (refs_dir / f'{cid}_{target_lang}' / 'refs') if refs_dir else None
                if char_refs and char_refs.is_dir():
                    for emo in EMOTIONS:
                        wav, txt = char_refs / f'{emo}.wav', char_refs / f'{emo}.txt'
                        if not (wav.is_file() and txt.is_file()): continue
                        for extra in (wav, txt, char_refs / f'{emo}.prompt_semantic.bin'):
                            if extra.is_file():
                                dst = f'{new_dir}/refs/{extra.name}'
                                entries.append((None, str(extra), dst))
                                files_index[dst] = {'bytes': extra.stat().st_size, 'sha256': sha256_file(extra)}

    total_bytes = sum(x['bytes'] for x in files_index.values())
    assert total_bytes < (1 << 31) - 16 * 1024 * 1024, f'Exceeds non-ZIP64 2GiB limit: {total_bytes}'

    manifest = {
        'schema': 'qiban-offline-voice/2',
        'id': f'snowbreak-allchars-{target_lang}-shared-v2',
        'title': f'尘白全员{lang_label}精调共享包（恩雅／芬妮／凯茜娅／琴诺）',
        'frontendRevision': frontend_rev,
        'voices': voices_list,
        'files': files_index,
    }
    manifest_bytes = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8')

    tmp_out = out_qvoice.with_suffix('.qvoice.tmp')
    open_zips: dict[pathlib.Path, zipfile.ZipFile] = {}
    try:
        for _, _, zp in SOURCES:
            open_zips[zp] = zipfile.ZipFile(zp, 'r')
        with zipfile.ZipFile(tmp_out, 'w', compression=zipfile.ZIP_STORED, allowZip64=False) as dst_zip:
            dst_zip.writestr('manifest.json', manifest_bytes)
            for idx, (src_zp, src_path, dst_path) in enumerate(entries, 1):
                src_ctx = open_zips[src_zp].open(src_path, 'r') if src_zp is not None else pathlib.Path(src_path).open('rb')
                with src_ctx as src_f, dst_zip.open(dst_path, 'w') as dst_f:
                    while True:
                        chunk = src_f.read(4 * 1024 * 1024)
                        if not chunk:
                            break
                        dst_f.write(chunk)
                if idx % 20 == 0 or idx == len(entries):
                    print(f'  [{target_lang}] packed {idx}/{len(entries)} entries...')
    finally:
        for z in open_zips.values():
            z.close()

    tmp_out.replace(out_qvoice)

    h = hashlib.sha256()
    sz = 0
    with out_qvoice.open('rb') as f:
        while True:
            b = f.read(4 * 1024 * 1024)
            if not b:
                break
            h.update(b)
            sz += len(b)
    summary = {
        'file': str(out_qvoice),
        'bytes': sz,
        'mb': round(sz / (1024 * 1024), 1),
        'sha256': h.hexdigest(),
        'voices': [v['title'] for v in voices_list],
        'entries': len(entries) + 1,
    }
    out_meta.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(summary, ensure_ascii=False))

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--refs-dir', type=pathlib.Path, default=ROOT / 'research/tts/emotion_refs')
    args = parser.parse_args()
    build_lang_pack('zh', DIST / 'Snowbreak-AllChars-ZH-Shared-v2.qvoice', DIST / 'Snowbreak-AllChars-ZH-Shared-v2-manifest.json', refs_dir=args.refs_dir)
    build_lang_pack('ja', DIST / 'Snowbreak-AllChars-JA-Shared-v2.qvoice', DIST / 'Snowbreak-AllChars-JA-Shared-v2-manifest.json', refs_dir=args.refs_dir)

if __name__ == '__main__':
    main()
