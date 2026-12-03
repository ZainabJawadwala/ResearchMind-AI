import { useRef, useState } from 'react';
import {
  UploadCloud,
  FileText,
  X,
  CheckCircle,
  AlertCircle,
  Loader2,
  FileSearch
} from 'lucide-react';

import api from './api';
import './PaperUpload.css';

function PaperUpload() {
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const validateFile = (file) => {
    if (!file) return false;

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Only PDF files are supported.');
      return false;
    }

    if (file.size > 20 * 1024 * 1024) {
      setError('File size must not exceed 20 MB.');
      return false;
    }

    setError('');
    setResult(null);
    setSelectedFile(file);

    return true;
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];

    if (file) {
      validateFile(file);
    }

    event.target.value = '';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);

    const file = event.dataTransfer.files?.[0];

    if (file) {
      validateFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || uploading) return;

    setUploading(true);
    setError('');
    setResult(null);

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const response = await api.post(
        '/api/papers/upload',
        formData,
        {
          timeout: 120000,
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        }
      );

      setResult(response.data);

    } catch (err) {
      console.error('PDF upload error:', err);

      const message =
        err.response?.data?.detail ||
        err.response?.data?.message ||
        err.message ||
        'Something went wrong while uploading the PDF.';

      setError(message);

    } finally {
      setUploading(false);
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    setResult(null);
    setError('');
  };

  return (
    <section className="pdf-upload-section">

      <div className="pdf-upload-heading">
        <div className="pdf-upload-icon">
          <FileSearch size={23} />
        </div>

        <div>
          <h3>Upload Research Paper</h3>
          <p>
            Upload a PDF document to extract its text for research analysis.
          </p>
        </div>
      </div>

      <div
        className={`pdf-dropzone ${dragging ? 'dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >

        <div className="upload-cloud-icon">
          <UploadCloud size={35} />
        </div>

        <h4>Drag and drop your PDF here</h4>

        <p>or</p>

        <button
          type="button"
          className="browse-button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          Browse Files
        </button>

        <small>PDF files only · Maximum size 20 MB</small>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleFileChange}
          hidden
        />

      </div>

      {selectedFile && (
        <div className="selected-file-card">

          <div className="selected-file-info">
            <div className="file-icon">
              <FileText size={22} />
            </div>

            <div>
              <strong>{selectedFile.name}</strong>

              <small>
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </small>
            </div>
          </div>

          <button
            type="button"
            className="remove-file-button"
            onClick={removeFile}
            disabled={uploading}
            aria-label="Remove selected file"
          >
            <X size={18} />
          </button>

        </div>
      )}

      {selectedFile && (
        <button
          type="button"
          className="upload-button"
          onClick={handleUpload}
          disabled={uploading}
        >
          {uploading ? (
            <>
              <Loader2 size={17} className="upload-spinner" />
              Extracting PDF...
            </>
          ) : (
            <>
              <UploadCloud size={17} />
              Upload and Extract Text
            </>
          )}
        </button>
      )}

      {error && (
        <div className="upload-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="upload-success">

          <div className="success-heading">
            <CheckCircle size={21} />

            <div>
              <h4>PDF Successfully Processed</h4>
              <p>Your document text has been extracted.</p>
            </div>
          </div>

          <div className="pdf-details-grid">

            <div>
              <small>Filename</small>
              <strong>{result.filename}</strong>
            </div>

            <div>
              <small>Total Pages</small>
              <strong>{result.total_pages}</strong>
            </div>

            <div>
              <small>Characters Extracted</small>
              <strong>
                {Number(result.character_count).toLocaleString()}
              </strong>
            </div>

          </div>

          {result.is_truncated && (
            <div className="truncated-warning">
              <AlertCircle size={17} />
              <span>
                The extracted text has been limited to 100,000 characters.
                The complete PDF was not included in this preview.
              </span>
            </div>
          )}

          <div className="extracted-text-container">

            <div className="extracted-text-heading">
              <h4>Extracted Text Preview</h4>
              <span>First 3,000 characters</span>
            </div>

            <pre>
              {(result.extracted_text || '').slice(0, 3000) ||
                'No text was returned.'}
            </pre>

          </div>

        </div>
      )}

    </section>
  );
}

export default PaperUpload;