# Database Design

> MongoDB collections, their fields and relationships.

[← Back to README](../README.md)

```mermaid
erDiagram
    USER ||--o| PATIENT : "patientRecord (role = patient)"
    USER ||--o{ PATIENT : "createdBy"
    PATIENT ||--o{ MEDICAL_IMAGE : "patient"
    USER ||--o{ MEDICAL_IMAGE : "uploadedBy"
    MEDICAL_IMAGE ||--o| ANALYSIS : "latestAnalysis"
    ANALYSIS }o--|| PATIENT : "patient"
    ANALYSIS }o--o| ANALYSIS : "progression.previousAnalysis"
    MEDICAL_IMAGE ||--|| GRIDFS_FILE : "fileId"
    ANALYSIS ||--o| GRIDFS_FILE : "heatmapFileId"
```

## Collections

### `users`
| Field | Type | Notes |
|---|---|---|
| fullName, email (unique, lowercase) | String | |
| passwordHash | String | bcrypt (12 rounds), never returned |
| role | enum | doctor · radiologist · patient · medical_student · researcher |
| isVerified | Boolean | set after email OTP |
| phone, organization, specialization, licenseNumber | String | optional |
| patientRecord | ObjectId → patients | patients only |
| lastLoginAt, createdAt, updatedAt | Date | |

### `otps`
`email`, `purpose` (`signup`/`reset`), `codeHash` (HMAC-SHA256), `attempts`, `expiresAt` — **TTL index** removes expired codes automatically.

### `patients`
`patientCode` (`LDX-000001`, unique, generated from the `counters` collection), `fullName`, `dateOfBirth`, `gender`, `email`, `phone`, `address`, `bloodGroup`, `medicalHistory`, `allergies`, `linkedUser`, `createdBy`, timestamps.

### `medicalimages`
| Field | Notes |
|---|---|
| patient, uploadedBy | references |
| modality | xray · ct · mri · ultrasound |
| bodyPart, clinicalNotes, studyDate | |
| fileId | GridFS id of the original |
| originalFileName, mimeType, sizeBytes, width, height | |
| patientDetailsVerified, verifiedAt | the upload checkbox |
| quality | blurPercent, sharpnessScore, brightness, contrast, passed, issues[] |
| latestAnalysis | → analyses |

### `analyses`
| Field | Notes |
|---|---|
| image, patient, requestedBy, modality | |
| reportNumber | `LDX-R-YYYYMMDD-NNNNN` |
| engine, engineMode | `ai` / `specialist` / `offline` |
| quality, qualityOverridden | snapshot at analysis time |
| isMedicalImage, bodyRegion, isNormal, primaryFinding, overallSeverityScore | |
| findings[] | name, confidence, severity, location, description, region {x,y,width,height}, source |
| modelInsights | specialist model name, metrics, predictions[], agreement |
| impression, differentialDiagnosis[], recommendations[], imageQualityNotes | |
| explanations | doctor, radiologist, patient, medical_student, researcher |
| keyTerms[] | term, meaning |
| heatmapFileId | GridFS id of the PNG |
| progression | hasBaseline, previous*, currentScore, changePercent, direction, progressionType, summary, details[] |
| similarCases | found, count, matchedFinding, averageSimilarity, message |
| embedding | 96-number image descriptor (`select: false`) |

Index: `{ patient: 1, modality: 1, createdAt: -1 }` for fast progression look-ups.

### `counters`
`{ _id: "patient" | "report", sequence }` — atomic `$inc` for human-readable IDs.

### GridFS bucket `medicalFiles`
`medicalFiles.files` + `medicalFiles.chunks` store original scans and heat maps (`metadata.kind = scan | heatmap`).

## Storage estimate
A 1 MB scan + ~0.6 MB heat map + small documents ≈ 1.7 MB per analysed study → about **300 studies** in the 512 MB free tier (more if you upload compressed JPEGs, which is recommended). Upgrade to Atlas M2/M5 or move files to object storage for larger volumes.
