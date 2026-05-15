import React, { useState, useRef, useEffect } from "react";

function SpeechCollector() {
  const [formData, setFormData] = useState({
    name: "",
    age: "",
    gender: "Male",
    place: "",
    email: "",
    qualification: "",
    language: "Hindi",
  });

  const [datasetInfo, setDatasetInfo] = useState(false);
  const [status, setStatus] = useState("Idle");
  const [timer, setTimer] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [audioURL, setAudioURL] = useState("");
  const [spectrogram, setSpectrogram] = useState("");
  const [quality, setQuality] = useState("");
  const [csvData, setCsvData] = useState([]);

  const mediaRecorder = useRef(null);
  const audioChunks = useRef([]);
  const intervalRef = useRef(null);

  const prompts = {
    Hindi:
      "नमस्ते, मेरा नाम ____ है। मैं भारत से हूँ और मुझे विभिन्न भाषाएँ सीखना पसंद है।",
    English:
      "Hello, my name is ____. I am from India and I enjoy learning different languages.",
    Dogri:
      "नमस्कार, मेरा नां ____ ऐ। में भारत तों हां ते मिन्नू वख-वख भाषावां सिखणा पसंद ऐ।",
  };

  useEffect(() => {
    loadTable();
  }, []);

  const loadTable = async () => {
    const res = await fetch("http://localhost:5000/get_data");
    const data = await res.json();
    setCsvData(data);
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const startRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    mediaRecorder.current = new MediaRecorder(stream);
    audioChunks.current = [];

    mediaRecorder.current.ondataavailable = (e) => {
      audioChunks.current.push(e.data);
    };

    mediaRecorder.current.onstop = () => {
      const blob = new Blob(audioChunks.current, { type: "audio/webm" });
      setRecordedBlob(blob);
      setAudioURL(URL.createObjectURL(blob));
      setStatus("Ready");
    };

    mediaRecorder.current.start();
    setRecording(true);
    setStatus("Recording in progress...");

    let sec = 0;
    intervalRef.current = setInterval(() => {
      sec++;
      setTimer(sec);
    }, 1000);
  };

  const stopRecording = () => {
    mediaRecorder.current.stop();
    clearInterval(intervalRef.current);
    setRecording(false);
    setStatus("Recording stopped");
  };

  const uploadAudio = async () => {
    if (!recordedBlob) {
      alert("Record first");
      return;
    }

    const fd = new FormData();

    Object.keys(formData).forEach((key) => {
      fd.append(key, formData[key]);
    });

    fd.append("audio", recordedBlob, "rec.webm");

    const res = await fetch("http://localhost:5000/upload", {
      method: "POST",
      body: fd,
    });

    const data = await res.json();

    if (data.error) {
      alert(data.error);
      return;
    }

    setSpectrogram(data.spectrogram);
    setQuality(data.quality);
    setStatus(`Saved | ${data.speaker_id}`);

    loadTable();
  };

  const rejectRecording = () => {
    setRecordedBlob(null);
    setAudioURL("");
    setSpectrogram("");
    setQuality("");
    setStatus("Rejected");
  };

  const reRecord = () => {
    rejectRecording();
    setTimer(0);
    setStatus("Re-record ready");
  };

  return (
    <div>
      <h1>SPEECH DATA COLLECTION</h1>

      <button onClick={() => setDatasetInfo(!datasetInfo)}>
        About Dataset
      </button>

      {datasetInfo && (
        <div className="info-box">
          Dataset for Spoken Language Identification using Hindi, English and Dogri.
        </div>
      )}

      <div className="main">
        <div className="left">
          <input name="name" placeholder="Name" onChange={handleChange} />
          <input name="age" placeholder="Age" onChange={handleChange} />
          <input name="place" placeholder="Place" onChange={handleChange} />
          <input name="email" placeholder="Email" onChange={handleChange} />
          <input
            name="qualification"
            placeholder="Qualification"
            onChange={handleChange}
          />

          <select name="gender" onChange={handleChange}>
            <option>Male</option>
            <option>Female</option>
          </select>

          <select name="language" onChange={handleChange}>
            <option>Hindi</option>
            <option>English</option>
            <option>Dogri</option>
          </select>

          <p>{status}</p>
        </div>

        <div className="right">
          <button className="start" onClick={startRecording}>
            Start
          </button>

          <button className="stop" onClick={stopRecording}>
            Stop
          </button>

          {recording && <p className="rec">● REC</p>}

          <p>{timer}s</p>

          {audioURL && <audio controls src={audioURL}></audio>}

          <button onClick={uploadAudio}>Accept</button>
          <button onClick={rejectRecording}>Reject</button>
          <button onClick={reRecord}>Re-record</button>

          {spectrogram && (
            <img
              src={`http://localhost:5000/spectrograms/${spectrogram}`}
              alt="spectrogram"
              width="100%"
            />
          )}

          <p>Quality: {quality}</p>
        </div>
      </div>

      <h3>Please Read:</h3>
      <div className="prompt">{prompts[formData.language]}</div>

      <h3>CSV Data</h3>
      <table>
        <thead>
          {csvData.length > 0 && (
            <tr>
              {Object.keys(csvData[0]).map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {csvData.map((row, i) => (
            <tr key={i}>
              {Object.values(row).map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default SpeechCollector;