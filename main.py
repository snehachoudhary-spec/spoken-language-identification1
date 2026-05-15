from flask_cors import CORS
import os
import numpy as np
import pandas as pd
import librosa
import librosa.display
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from flask import Flask, render_template, request, jsonify, send_from_directory
from datetime import datetime
from pydub import AudioSegment
import csv
import hashlib

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__)
CORS(app)

DATASET_FOLDER = os.path.join(BASE_DIR, "dataset")
SPECTRO_FOLDER = os.path.join(BASE_DIR, "spectrograms")

os.makedirs(DATASET_FOLDER, exist_ok=True)
os.makedirs(SPECTRO_FOLDER, exist_ok=True)

# ---------------- HELPERS ---------------- #

def get_speaker_id(name, email):
    name_clean = name.strip().upper().replace(" ", "_")
    hash_id = hashlib.md5((name + email).encode()).hexdigest()[:6].upper()
    return f"SPK_{name_clean}_{hash_id}"

def get_age_group(age):
    age = int(age)
    if age < 20: return "Teen"
    elif age < 35: return "Young"
    elif age < 50: return "Adult"
    else: return "Senior"

def preprocess_signal(y):
    if np.max(np.abs(y)) != 0:
        y = y / np.max(np.abs(y))
    y, _ = librosa.effects.trim(y)
    return y

def is_silent(y, threshold=0.01):
    return np.sqrt(np.mean(y**2)) < threshold

def compute_quality(y, sr):
    rms = np.sqrt(np.mean(y**2))
    zcr = np.mean(librosa.feature.zero_crossing_rate(y))
    duration = librosa.get_duration(y=y, sr=sr)
    score = min(rms*100,40) + max(0,30-(zcr*100)) + min(duration*10,30)
    return round(max(0,min(100,score)),2)

# ---------------- FRAME FEATURES ---------------- #

def extract_frame_features(file_path, speaker_id, rel_audio, language):

    y, sr = librosa.load(file_path, sr=22050)

    frame_length = int(0.025 * sr)
    hop_length = int(0.010 * sr)

    frames = librosa.util.frame(y, frame_length=frame_length,
                               hop_length=hop_length).T

    features_list = []

    for i, frame in enumerate(frames):

        window = np.hamming(len(frame))
        frame = frame * window

        if np.sum(np.abs(frame)) < 1e-5:
            continue

        zcr = np.mean(librosa.feature.zero_crossing_rate(frame))
        energy = np.sum(frame**2)

        # MFCC
        mfcc = librosa.feature.mfcc(y=frame, sr=sr, n_mfcc=13)
        mfcc = np.mean(mfcc, axis=1)

        # Delta & Delta-Delta
        delta = librosa.feature.delta(mfcc)
        delta2 = librosa.feature.delta(mfcc, order=2)

        feature_dict = {
            "speaker_id": speaker_id,
            "file": rel_audio,
            "frame_no": i,
            "zcr": zcr,
            "energy": energy,
            "language": language
        }

        for j in range(13):
            feature_dict[f"mfcc_{j+1}"] = mfcc[j]
            feature_dict[f"delta_{j+1}"] = delta[j]
            feature_dict[f"delta2_{j+1}"] = delta2[j]

        features_list.append(feature_dict)

    return features_list

# ---------------- ROUTES ---------------- #

@app.route("/")
def index():
    return "Flask backend is running"

@app.route('/spectrograms/<path:filename>')
def spec(filename):
    return send_from_directory(SPECTRO_FOLDER, filename)

@app.route("/get_data")
def get_data():
    path = os.path.join(BASE_DIR, "../dataset.csv")
    if not os.path.exists(path):
        return jsonify([])
    df = pd.read_csv(path, on_bad_lines='skip')
    return df.to_json(orient="records")

@app.route("/upload", methods=["POST"])
def upload():

    name = request.form.get("name")
    age = request.form.get("age")
    gender = request.form.get("gender")
    place = request.form.get("place")
    email = request.form.get("email")
    qualification = request.form.get("qualification")
    language = request.form.get("language")
    audio = request.files["audio"]

    speaker_id = get_speaker_id(name, email)
    age_group = get_age_group(age)
    timestamp = datetime.now().strftime('%Y%m%d%H%M%S')

    audio_path = os.path.join(DATASET_FOLDER, language, gender, age_group, speaker_id, "audio")
    os.makedirs(audio_path, exist_ok=True)

    webm = os.path.join(audio_path, f"{speaker_id}_{timestamp}.webm")
    wav = webm.replace(".webm",".wav")

    audio.save(webm)
    AudioSegment.from_file(webm, format="webm").export(wav, format="wav")
    os.remove(webm)

    y, sr = librosa.load(wav, sr=22050)
    y = preprocess_signal(y)

    quality = compute_quality(y, sr)

    if is_silent(y):
        os.remove(wav)
        return jsonify({"error":"Silence detected","quality":quality})

    # -------- SPECTROGRAM -------- #
    spec_path = os.path.join(SPECTRO_FOLDER, language, gender, age_group, speaker_id)
    os.makedirs(spec_path, exist_ok=True)

    S = librosa.feature.melspectrogram(y=y, sr=sr)
    S_db = librosa.power_to_db(S, ref=np.max)

    spec_name = os.path.basename(wav).replace(".wav",".png")

    plt.figure(figsize=(8,3))
    librosa.display.specshow(S_db, sr=sr)
    plt.colorbar()
    plt.savefig(os.path.join(spec_path, spec_name))
    plt.close()

    rel_audio = os.path.relpath(wav, DATASET_FOLDER)
    rel_spec = f"{language}/{gender}/{age_group}/{speaker_id}/{spec_name}"

    # -------- SAVE dataset.csv -------- #
    record = {
        "speaker_id": speaker_id,
        "file": rel_audio,
        "spectrogram": rel_spec,
        "name": name,
        "age": age,
        "gender": gender,
        "place": place,
        "email": email,
        "qualification": qualification,
        "language": language,
        "quality_score": quality
    }

    dataset_path = os.path.join(BASE_DIR, "../dataset.csv")
    pd.DataFrame([record]).to_csv(dataset_path, mode='a',
        header=not os.path.exists(dataset_path),
        index=False, quoting=csv.QUOTE_ALL)

    # -------- SAVE features.csv -------- #
    frame_features = extract_frame_features(
        wav, speaker_id, rel_audio, language
    )

    features_path = os.path.join(BASE_DIR, "../features.csv")

    pd.DataFrame(frame_features).to_csv(features_path,
        mode='a',
        header=not os.path.exists(features_path),
        index=False)

    return jsonify({
        "spectrogram": rel_spec,
        "quality": quality,
        "speaker_id": speaker_id
    })

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port)