"""정해진 문장(그림책, 따라 말하기)을 Kokoro 음성으로 미리 만들기. 문장을 바꿨을 때만 실행

준비: pip install kokoro-onnx soundfile, ffmpeg, 모델 파일 2개
      https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
실행: node scripts/sentences.js | python scripts/audio.py <모델 폴더>
      새 문장만 만들기. 목소리를 바꿨으면 public/audio의 파일을 먼저 삭제
"""
import hashlib, json, pathlib, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor

import onnxruntime
import soundfile
from kokoro_onnx import Kokoro

VOICE, SPEED = "af_heart", 1.0  # 0.8보다 느리면 문장 앞에 군소리('잇')가 생김. 느리게 듣기는 재생 속도로 처리
SAY = {"Heungbu": "Hungboo", "Nolbu": "Nohlboo", "Golu": "Goloo", "Chhotu": "Chotoo"}  # 발음용 표기
WORKERS = 4

root = pathlib.Path(__file__).resolve().parent.parent
audio = root / "public/audio"
source = root / "public/clips.js"


def init(models):
    global kokoro
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 1
    session = onnxruntime.InferenceSession(f"{models}/kokoro-v1.0.onnx", options)
    kokoro = Kokoro.from_session(session, f"{models}/voices-v1.0.bin")


def make(text):
    spoken = text
    for name, sound in SAY.items():
        spoken = spoken.replace(name, sound)
    samples, rate = kokoro.create(spoken, voice=VOICE, speed=SPEED, lang="en-us")
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        soundfile.write(wav.name, samples, rate)
        mp3 = subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-i", wav.name, "-af", "loudnorm=I=-17:TP=-1.5", "-ar", "24000", "-ac", "1", "-b:a", "32k", "-map_metadata", "-1", "-f", "mp3", "-"],
            check=True, capture_output=True).stdout
    name = hashlib.sha1(mp3).hexdigest()[:10]
    (audio / f"{name}.mp3").write_bytes(mp3)
    return name


if __name__ == "__main__":
    texts = json.load(sys.stdin)
    before = json.loads(source.read_text().split("CLIPS = ", 1)[1].rstrip(";\n"))
    clips = {t: before[t] for t in texts if t in before and (audio / f"{before[t]}.mp3").exists()}
    todo = [t for t in texts if t not in clips]
    with ProcessPoolExecutor(WORKERS, initializer=init, initargs=(sys.argv[1],)) as pool:
        clips |= dict(zip(todo, pool.map(make, todo)))
    clips = {t: clips[t] for t in texts}
    for old in audio.glob("*.mp3"):
        if old.stem not in clips.values():
            old.unlink()
    source.write_text("// 미리 만든 음성. scripts/audio.py가 생성\nexport const CLIPS = " + json.dumps(clips, ensure_ascii=False, indent=2) + ";\n")
    print(len(todo), "made,", len(clips), "clips")
