import React, { useState } from "react";
import axios from "axios";

function UploadForm() {
  const [formData, setFormData] = useState({
    name: "",
    age: "",
    gender: "",
    place: "",
    email: "",
    qualification: "",
    language: ""
  });

  const [audio, setAudio] = useState(null);
  const [result, setResult] = useState(null);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleAudio = (e) => {
    setAudio(e.target.files[0]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const data = new FormData();

    Object.keys(formData).forEach((key) => {
      data.append(key, formData[key]);
    });

    data.append("audio", audio);

    try {
      const response = await axios.post(
        "http://localhost:5000/upload",
        data
      );

      setResult(response.data);
    } catch (error) {
      alert("Upload failed");
    }
  };

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <input name="name" placeholder="Name" onChange={handleChange} />
        <input name="age" placeholder="Age" onChange={handleChange} />

        <select name="gender" onChange={handleChange}>
          <option>Male</option>
          <option>Female</option>
        </select>

        <input name="place" placeholder="Place" onChange={handleChange} />
        <input name="email" placeholder="Email" onChange={handleChange} />
        <input
          name="qualification"
          placeholder="Qualification"
          onChange={handleChange}
        />

        <select name="language" onChange={handleChange}>
          <option>Hindi</option>
          <option>English</option>
          <option>Dogri</option>
        </select>

        <input type="file" accept="audio/*" onChange={handleAudio} />

        <button type="submit">Upload</button>
      </form>

      {result && (
        <div>
          <h3>Upload Successful</h3>
          <p>Speaker ID: {result.speaker_id}</p>
          <p>Quality: {result.quality}</p>

          <img
            src={`http://localhost:5000/spectrograms/${result.spectrogram}`}
            alt="Spectrogram"
            width="500"
          />
        </div>
      )}
    </div>
  );
}

export default UploadForm;