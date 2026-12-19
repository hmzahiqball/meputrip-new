import { useState } from "react";
import { Upload } from "lucide-react";
import { formatBytes, uploadToStorage } from "./cmsApi";
import { assetUrl } from "../utils/assetUrl";

export interface MediaFormState {
  mediaId: string | null;
  url: string;
  altText: string;
  caption: string;
  title: string;
  author: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  storageBucket: string | null;
  storagePath: string | null;
}

export function emptyMediaState(): MediaFormState {
  return {
    mediaId: null,
    url: "",
    altText: "",
    caption: "",
    title: "",
    author: "",
    sourceUrl: "",
    license: "",
    licenseUrl: "",
    storageBucket: null,
    storagePath: null,
  };
}

export default function MediaField({
  label,
  folder,
  value,
  onChange,
  accept = "image/*",
  showAttribution = true,
}: {
  label: string;
  folder: "destinations" | "packages" | "industry" | "gallery" | "pdfs";
  value: MediaFormState;
  onChange: (next: MediaFormState) => void;
  accept?: string;
  showAttribution?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadNote, setUploadNote] = useState("");

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadError("");
    setUploadNote("");
    try {
      const { publicUrl, storagePath, originalSize, finalSize } =
        await uploadToStorage(file, folder);
      setUploadNote(
        finalSize < originalSize
          ? `Foto dioptimalkan: ${formatBytes(originalSize)} → ${formatBytes(finalSize)}`
          : `Terunggah (${formatBytes(finalSize)})`,
      );
      onChange({
        ...value,
        url: publicUrl,
        storageBucket: "meputrip-assets",
        storagePath,
        title: value.title || file.name,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload gagal.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="cms-subbox">
      <div className="cms-actions">
        <strong>{label}</strong>
        <label className="cms-btn ghost" style={{ cursor: "pointer" }}>
          <Upload size={15} />
          {uploading ? "Mengunggah..." : "Upload ke Supabase Storage"}
          <input
            type="file"
            accept={accept}
            hidden
            disabled={uploading}
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>
      </div>
      {uploadError && <p className="cms-alert error">{uploadError}</p>}
      {uploadNote && (
        <p className="cms-alert ok" role="status">
          {uploadNote}
        </p>
      )}
      {value.url && accept.startsWith("image") && (
        <img
          className="cms-preview-img"
          src={assetUrl(value.url)}
          alt={value.altText || "Preview"}
        />
      )}
      <div className="cms-form-row">
        <label className="cms-field">
          URL Foto / File
          <input
            value={value.url}
            onChange={(e) => onChange({ ...value, url: e.target.value })}
            placeholder="https://... atau /images/..."
          />
        </label>
        <label className="cms-field">
          Alt Text
          <input
            value={value.altText}
            onChange={(e) => onChange({ ...value, altText: e.target.value })}
            placeholder="Deskripsi singkat gambar"
          />
        </label>
      </div>
      {showAttribution && (
        <details>
          <summary style={{ cursor: "pointer", fontSize: "0.85rem" }}>
            Atribusi / Kredit Foto (opsional)
          </summary>
          <div className="cms-form" style={{ marginTop: 10 }}>
            <div className="cms-form-row">
              <label className="cms-field">
                Caption
                <input
                  value={value.caption}
                  onChange={(e) =>
                    onChange({ ...value, caption: e.target.value })
                  }
                />
              </label>
              <label className="cms-field">
                Author
                <input
                  value={value.author}
                  onChange={(e) =>
                    onChange({ ...value, author: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="cms-form-row">
              <label className="cms-field">
                Lisensi (mis. CC BY-SA 4.0)
                <input
                  value={value.license}
                  onChange={(e) =>
                    onChange({ ...value, license: e.target.value })
                  }
                />
              </label>
              <label className="cms-field">
                URL Sumber
                <input
                  value={value.sourceUrl}
                  onChange={(e) =>
                    onChange({ ...value, sourceUrl: e.target.value })
                  }
                />
              </label>
            </div>
            <label className="cms-field">
              URL Lisensi
              <input
                value={value.licenseUrl}
                onChange={(e) =>
                  onChange({ ...value, licenseUrl: e.target.value })
                }
              />
            </label>
          </div>
        </details>
      )}
    </div>
  );
}
