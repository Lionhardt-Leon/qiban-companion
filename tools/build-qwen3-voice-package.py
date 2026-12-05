"""Build Qiban Qwen3-TTS-0.6B all-characters offline voice package (.qvoice, schema qiban-qwen3-tts/1)."""
import hashlib
import json
import pathlib
import zipfile
import librosa
import soundfile as sf

ROOT = pathlib.Path(__file__).resolve().parents[1]
MODEL_SRC = ROOT / 'research/qwen3-tts/models/Qwen3-TTS-12Hz-0.6B-Base-4bit'
STAGE_VOICES = ROOT / 'research/qwen3-tts/pack_voices_24k'
OUT_QVOICE = ROOT / 'dist/Qwen3-TTS-0.6B-AllChars-v1.qvoice'
OUT_META = ROOT / 'dist/Qwen3-TTS-0.6B-AllChars-v1-manifest.json'

VOICES = [
    {
        'id': 'enya',
        'title': '恩雅（Qwen3-0.6B）',
        'language': 'zh',
        'src': ROOT / 'research/tts/dataset/decoded/Chinese-617263245.wav',
        'refText': '今天也辛苦了，待会儿我来帮你按摩一下吧！',
    },
    {
        'id': 'fenny',
        'title': '芬妮（Qwen3-0.6B）',
        'language': 'zh',
        'src': ROOT / 'research/tts/characters/fenny/dataset/decoded/Chinese-442825122.wav',
        'refText': '你猜猜我等你多久了？今天都去哪儿了？',
    },
    {
        'id': 'cherno',
        'title': '琴诺（Qwen3-0.6B）',
        'language': 'zh',
        'src': ROOT / 'research/tts/characters/cherno/dataset/decoded/Chinese-1043630405.wav',
        'refText': '分析员来了吗？啊，我也刚到，没有等很久。',
    },
    {
        'id': 'katya',
        'title': '凯茜娅（Qwen3-0.6B）',
        'language': 'zh',
        'src': ROOT / 'research/tts/characters/katya/dataset/decoded/Chinese-278066813.wav',
        'refText': '还需要自我介绍吗？凯茜娅·克莱因，仅此而已。',
    },
]

SKIP_MODEL_FILES = {'.gitattributes', 'README.md'}

def sha256_file(path: pathlib.Path) -> tuple[int, str]:
    h = hashlib.sha256()
    total = 0
    with path.open('rb') as f:
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk)
            total += len(chunk)
    return total, h.hexdigest()

def main():
    assert MODEL_SRC.is_dir(), f'Missing 4-bit MLX model dir: {MODEL_SRC}'
    STAGE_VOICES.mkdir(parents=True, exist_ok=True)
    OUT_QVOICE.parent.mkdir(parents=True, exist_ok=True)

    entries: list[tuple[str, pathlib.Path]] = []
    manifest_voices = []

    # 1. Model files under model/
    for p in sorted(MODEL_SRC.rglob('*')):
        if not p.is_file():
            continue
        rel = p.relative_to(MODEL_SRC).as_posix()
        if rel.startswith('.') or rel in SKIP_MODEL_FILES or '/.' in rel:
            continue
        entries.append((f'model/{rel}', p))

    # 2. 24kHz mono PCM16 character reference clips under voices/
    for v in VOICES:
        assert v['src'].is_file(), f"Missing reference WAV: {v['src']}"
        out_wav = STAGE_VOICES / f"{v['id']}.wav"
        audio, _ = librosa.load(str(v['src']), sr=24000, mono=True)
        sf.write(str(out_wav), audio, 24000, subtype='PCM_16')
        arc_path = f"voices/{v['id']}.wav"
        entries.append((arc_path, out_wav))
        manifest_voices.append({
            'id': v['id'],
            'title': v['title'],
            'language': v['language'],
            'refAudio': arc_path,
            'refText': v['refText'],
        })

    # 3. Hash all files and write manifest.json
    files_index = {}
    total_bytes = 0
    for arc_path, disk_path in entries:
        size, digest = sha256_file(disk_path)
        assert size <= 1536 * 1024 * 1024, f'File exceeds 1.5GB iOS stream cap: {arc_path} ({size})'
        files_index[arc_path] = {'bytes': size, 'sha256': digest}
        total_bytes += size

    assert total_bytes <= 3_000_000_000, f'Package exceeds 3GB cap: {total_bytes}'
    manifest = {
        'schema': 'qiban-qwen3-tts/1',
        'id': 'qwen3-0.6b-base-4bit-allchars-v1',
        'title': 'Qwen3-0.6B 全员单模型（恩雅／芬妮／琴诺／凯茜娅）',
        'modelDir': 'model',
        'voices': manifest_voices,
        'files': files_index,
    }
    manifest_bytes = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8')
    assert len(manifest_bytes) <= 512 * 1024

    # 4. Write stored (uncompressed, non-ZIP64) .qvoice archive for zero-RAM iOS streaming
    tmp_out = OUT_QVOICE.with_suffix('.qvoice.tmp')
    with zipfile.ZipFile(tmp_out, 'w', compression=zipfile.ZIP_STORED, allowZip64=False) as zf:
        zf.writestr('manifest.json', manifest_bytes)
        for arc_path, disk_path in entries:
            zf.write(disk_path, arc_path)
    tmp_out.replace(OUT_QVOICE)

    pkg_size, pkg_sha = sha256_file(OUT_QVOICE)
    summary = {
        'file': str(OUT_QVOICE),
        'bytes': pkg_size,
        'mb': round(pkg_size / (1024 * 1024), 1),
        'sha256': pkg_sha,
        'entries': len(entries) + 1,
        'voices': [v['title'] for v in manifest_voices],
    }
    OUT_META.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(summary, ensure_ascii=False))

if __name__ == '__main__':
    main()
