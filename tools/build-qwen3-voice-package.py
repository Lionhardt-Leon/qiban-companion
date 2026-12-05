"""Build slim Qiban Qwen3-TTS-0.6B all-characters offline voice package (~765 MB, schema qiban-qwen3-tts/1).

Optimizations for iPhone Jetsam RAM & storage:
1. Quantize talker.model.text_embedding.weight (593.5 MB BF16) -> MLX affine 4-bit group_size=64 (162 MB).
2. Strip unused speech_tokenizer encoder.* weights (-214.5 MB).
3. Cast speech_tokenizer decoder.* Conv/Linear/Codebook weights F32 -> BF16 (-218 MB, preserves FP32 exponent range).
4. Pre-extract 4KB float32 speaker embeddings (voices/*.emb.bin) on GPU so iPhone skips loading SpeakerEncoder for built-in characters.
"""
import hashlib
import json
import pathlib
import sys
import zipfile
import librosa
import numpy as np
import soundfile as sf
import torch
from safetensors import safe_open
from safetensors.torch import save_file

ROOT = pathlib.Path(__file__).resolve().parents[1]
MODEL_SRC = ROOT / 'research/qwen3-tts/models/Qwen3-TTS-12Hz-0.6B-Base-4bit'
BASE_PYTORCH_DIR = ROOT / 'research/qwen3-tts/models/Qwen3-TTS-12Hz-0.6B-Base'
STAGE_DIR = ROOT / 'research/qwen3-tts/slim_stage'
OUT_QVOICE = ROOT / 'dist/Qwen3-TTS-0.6B-AllChars-v2-Slim.qvoice'
OUT_META = ROOT / 'dist/Qwen3-TTS-0.6B-AllChars-v2-Slim-manifest.json'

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

SKIP_MODEL_FILES = {'.gitattributes', 'README.md', 'model.safetensors', 'model.safetensors.index.json', 'speech_tokenizer/model.safetensors'}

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

def quantize_mlx_affine_4bit(tensor_bf16: torch.Tensor, group_size: int = 64):
    """Exact MLX affine 4-bit quantization: 8x4-bit unsigned nibbles packed little-endian into uint32."""
    assert tensor_bf16.ndim == 2 and tensor_bf16.shape[1] % group_size == 0
    rows, cols = tensor_bf16.shape
    num_groups = cols // group_size
    x = tensor_bf16.float().reshape(rows, num_groups, group_size)
    x_min = x.amin(dim=-1)  # [rows, num_groups]
    x_max = x.amax(dim=-1)
    scales = (x_max - x_min) / 15.0
    # Avoid division by zero for constant groups
    safe_scales = torch.where(scales > 1e-12, scales, torch.ones_like(scales))
    q = torch.round((x - x_min.unsqueeze(-1)) / safe_scales.unsqueeze(-1)).clamp(0, 15).to(torch.int64)
    q = torch.where(scales.unsqueeze(-1) > 1e-12, q, torch.zeros_like(q))

    # Pack 8 nibbles -> 1 uint32 (little-endian nibble order: nibble 0 in bits 0..3, nibble 7 in bits 28..31)
    q_flat = q.reshape(rows, cols // 8, 8)
    packed = torch.zeros((rows, cols // 8), dtype=torch.int64)
    for bit_idx in range(8):
        packed |= (q_flat[:, :, bit_idx] << (4 * bit_idx))
    packed_u32 = packed.to(torch.uint32)
    scales_bf16 = scales.to(torch.bfloat16)
    biases_bf16 = x_min.to(torch.bfloat16)

    # Round-trip accuracy self-check on first 512 rows
    test_u = packed_u32[:512].to(torch.int64)
    unpacked = torch.stack([(test_u >> (4 * i)) & 0xF for i in range(8)], dim=-1).reshape(512, num_groups, group_size).float()
    recon = unpacked * scales_bf16[:512].float().unsqueeze(-1) + biases_bf16[:512].float().unsqueeze(-1)
    rmse = torch.sqrt(torch.mean((recon - x[:512]) ** 2)).item()
    assert rmse < 0.01, f'4-bit text_embedding quantization RMSE too high: {rmse}'
    print(f'  4-bit text_embedding quantized cleanly: shape={tuple(packed_u32.shape)} u32, RMSE={rmse:.6f}')
    return packed_u32, scales_bf16, biases_bf16

def build_slim_model_safetensors(dst_path: pathlib.Path):
    src_path = MODEL_SRC / 'model.safetensors'
    print('Slimming model.safetensors (quantizing 593.5MB text_embedding -> 162MB 4-bit)...')
    out_tensors = {}
    with safe_open(str(src_path), framework='pt', device='cpu') as f:
        for k in f.keys():
            t = f.get_tensor(k)
            if k == 'talker.model.text_embedding.weight':
                w_u32, scales, biases = quantize_mlx_affine_4bit(t, group_size=64)
                out_tensors['talker.model.text_embedding.weight'] = w_u32
                out_tensors['talker.model.text_embedding.scales'] = scales
                out_tensors['talker.model.text_embedding.biases'] = biases
            else:
                out_tensors[k] = t
    save_file(out_tensors, str(dst_path))
    print(f'  model.safetensors: {src_path.stat().st_size/1024**2:.1f} MB -> {dst_path.stat().st_size/1024**2:.1f} MB')

def build_slim_speech_tokenizer(dst_path: pathlib.Path):
    src_path = MODEL_SRC / 'speech_tokenizer' / 'model.safetensors'
    print('Slimming speech_tokenizer/model.safetensors (drop dead encoder + cast decoder tensors F32 -> BF16)...')
    out_tensors = {}
    dropped = 0
    cast_count = 0
    with safe_open(str(src_path), framework='pt', device='cpu') as f:
        for k in f.keys():
            if k.startswith('encoder.') or '.encoder.' in k:
                dropped += 1
                continue
            t = f.get_tensor(k)
            # Keep tiny 1D vectors (SnakeBeta alpha/beta, norms, cluster_usage) in FP32 for exact numerical precision;
            # cast multi-dim Conv/Linear/Codebook weights to BF16 (same exponent range as FP32, half size!).
            if t.dtype == torch.float32 and t.ndim >= 2 and not k.endswith('cluster_usage'):
                t = t.to(torch.bfloat16)
                cast_count += 1
            out_tensors[k] = t
    save_file(out_tensors, str(dst_path))
    print(f'  speech_tokenizer: dropped {dropped} encoder tensors, cast {cast_count} decoder tensors to BF16: '
          f'{src_path.stat().st_size/1024**2:.1f} MB -> {dst_path.stat().st_size/1024**2:.1f} MB')

def extract_speaker_embeddings(voices_dir: pathlib.Path):
    print('Pre-extracting 4KB float32 speaker embeddings on GPU for zero-overhead iPhone startup...')
    sys.path.insert(0, str(ROOT / 'research/qwen3-tts/pydeps'))
    sys.path.insert(0, str(ROOT / 'research/qwen3-tts/Qwen3-TTS'))
    from qwen_tts import Qwen3TTSModel
    from qwen_tts.core.models.modeling_qwen3_tts import mel_spectrogram

    device = 'cuda:0' if torch.cuda.is_available() else 'cpu'
    dtype = torch.bfloat16 if device.startswith('cuda') else torch.float32
    m = Qwen3TTSModel.from_pretrained(str(BASE_PYTORCH_DIR), device_map=device, dtype=dtype, attn_implementation='sdpa')
    for v in VOICES:
        wav_path = voices_dir / f"{v['id']}.wav"
        w, _ = librosa.load(str(wav_path), sr=24000, mono=True)
        mel = mel_spectrogram(
            torch.from_numpy(w.astype(np.float32)).unsqueeze(0),
            n_fft=1024, num_mels=128, sampling_rate=24000,
            hop_size=256, win_size=1024, fmin=0, fmax=12000,
        ).transpose(1, 2).to(device=device, dtype=dtype)
        with torch.no_grad():
            emb = m.model.speaker_encoder(mel).float().cpu().numpy().reshape(-1).astype('<f4')
        assert emb.shape == (1024,), f'Unexpected speaker embedding shape: {emb.shape}'
        emb_path = voices_dir / f"{v['id']}.emb.bin"
        emb_path.write_bytes(emb.tobytes())
        print(f"  {v['id']}.emb.bin: {emb_path.stat().st_size} B, norm={float(np.linalg.norm(emb)):.3f}")
    del m
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

def main():
    assert MODEL_SRC.is_dir(), f'Missing 4-bit MLX model dir: {MODEL_SRC}'
    slim_model_dir = STAGE_DIR / 'model'
    slim_st_dir = slim_model_dir / 'speech_tokenizer'
    voices_dir = STAGE_DIR / 'voices'
    slim_st_dir.mkdir(parents=True, exist_ok=True)
    voices_dir.mkdir(parents=True, exist_ok=True)

    slim_model_st = slim_model_dir / 'model.safetensors'
    slim_tok_st = slim_st_dir / 'model.safetensors'
    build_slim_model_safetensors(slim_model_st)
    build_slim_speech_tokenizer(slim_tok_st)

    entries: list[tuple[str, pathlib.Path]] = [
        ('model/model.safetensors', slim_model_st),
        ('model/speech_tokenizer/model.safetensors', slim_tok_st),
    ]
    for p in sorted(MODEL_SRC.rglob('*')):
        if not p.is_file():
            continue
        rel = p.relative_to(MODEL_SRC).as_posix()
        if rel.startswith('.') or rel in SKIP_MODEL_FILES or '/.' in rel:
            continue
        entries.append((f'model/{rel}', p))

    # Prepare 24kHz mono PCM16 WAVs + pre-extracted 4KB speaker embeddings
    for v in VOICES:
        assert v['src'].is_file(), f"Missing reference WAV: {v['src']}"
        out_wav = voices_dir / f"{v['id']}.wav"
        audio, _ = librosa.load(str(v['src']), sr=24000, mono=True)
        sf.write(str(out_wav), audio, 24000, subtype='PCM_16')

    extract_speaker_embeddings(voices_dir)

    manifest_voices = []
    for v in VOICES:
        wav_arc = f"voices/{v['id']}.wav"
        emb_arc = f"voices/{v['id']}.emb.bin"
        entries.append((wav_arc, voices_dir / f"{v['id']}.wav"))
        entries.append((emb_arc, voices_dir / f"{v['id']}.emb.bin"))
        manifest_voices.append({
            'id': v['id'],
            'title': v['title'],
            'language': v['language'],
            'refAudio': wav_arc,
            'refText': v['refText'],
        })

    files_index = {}
    total_bytes = 0
    for arc_path, disk_path in entries:
        size, digest = sha256_file(disk_path)
        assert size <= 1536 * 1024 * 1024, f'File exceeds 1.5GB cap: {arc_path} ({size})'
        files_index[arc_path] = {'bytes': size, 'sha256': digest}
        total_bytes += size

    manifest = {
        'schema': 'qiban-qwen3-tts/1',
        'id': 'qwen3-0.6b-base-4bit-slim-allchars-v2',
        'title': 'Qwen3-0.6B 极瘦全员版（恩雅／芬妮／琴诺／凯茜娅）',
        'modelDir': 'model',
        'voices': manifest_voices,
        'files': files_index,
    }
    manifest_bytes = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8')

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
