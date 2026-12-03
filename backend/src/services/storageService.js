// Stores binary files (scans and heat maps) in MongoDB GridFS so the
// app keeps working on hosts with ephemeral disks such as Render free tier.
const mongoose = require('mongoose');

const BUCKET_NAME = 'medicalFiles';

const getBucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET_NAME });

function saveBuffer(buffer, filename, contentType, metadata = {}) {
  return new Promise((resolve, reject) => {
    const stream = getBucket().openUploadStream(filename, { contentType, metadata });
    stream.on('error', reject);
    stream.on('finish', () => resolve(stream.id));
    stream.end(buffer);
  });
}

async function readBuffer(fileId) {
  const chunks = [];
  const stream = getBucket().openDownloadStream(new mongoose.Types.ObjectId(fileId));
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function getFileInfo(fileId) {
  const [file] = await getBucket().find({ _id: new mongoose.Types.ObjectId(fileId) }).toArray();
  return file || null;
}

async function streamToResponse(fileId, res, { downloadName, inline = true } = {}) {
  const info = await getFileInfo(fileId);
  if (!info) {
    res.status(404).json({ message: 'File not found' });
    return;
  }
  res.setHeader('Content-Type', info.contentType || 'application/octet-stream');
  res.setHeader('Content-Length', info.length);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  const name = (downloadName || info.filename).replace(/[^\w.\- ]/g, '_');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${name}"`);
  getBucket().openDownloadStream(info._id).on('error', () => res.end()).pipe(res);
}

async function deleteFile(fileId) {
  if (!fileId) return;
  try {
    await getBucket().delete(new mongoose.Types.ObjectId(fileId));
  } catch (error) {
    console.warn(`Could not delete file ${fileId}: ${error.message}`);
  }
}

module.exports = { saveBuffer, readBuffer, getFileInfo, streamToResponse, deleteFile };
