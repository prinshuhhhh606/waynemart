const fs = require('fs');
const path = require('path');
const { sendError } = require('../views/apiResponseView');

const SAFE_DOCUMENT_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

/**
 * Allows only safe seller tax/registration metadata keys supplied by the client.
 * Never accepts client-provided documentUrls or verified flags.
 */
function sanitizeSellerDocumentMetadata(rawDocuments) {
  if (!rawDocuments || typeof rawDocuments !== 'object' || Array.isArray(rawDocuments)) {
    return {};
  }
  const safe = {};
  for (const field of ['gstNumber', 'panNumber', 'fssaiLicense']) {
    if (typeof rawDocuments[field] === 'string' && rawDocuments[field].trim()) {
      safe[field] = rawDocuments[field].trim();
    }
  }
  return safe;
}

/**
 * Builds server-generated private document descriptors from uploaded multer files.
 */
function buildUploadedSellerDocuments(files = {}) {
  return [
    ...(files.identityDocument || []).map((file) => ({
      name: 'Identity Document',
      url: file.filename,
      verified: false,
    })),
    ...(files.businessDocument || []).map((file) => ({
      name: 'Business Registration Document',
      url: file.filename,
      verified: false,
    })),
  ];
}

/**
 * Converts temporary multer filenames to store-bound admin document API routes.
 */
function mapSellerDocumentsForStore(storeId, docs = []) {
  return docs.map((doc) => ({
    name: doc.name,
    verified: false,
    url: `/admin/sellers/${storeId}/documents/${doc.url}`,
  }));
}

/**
 * Removes uploaded files from disk when registration validation fails before persistence.
 */
function cleanupUploadedFiles(files = {}) {
  if (!files || typeof files !== 'object') return;
  const list = Array.isArray(files) ? files : Object.values(files).flat();
  for (const file of list) {
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlink(file.path, () => {});
    }
  }
}

/**
 * Safely streams a private uploaded KYC/application file with path-traversal protection
 * and private no-store cache headers.
 */
function sendPrivateDocumentFile(res, next, { rootDir, filename, notFoundMessage = 'Document not found.' }) {
  const rawName = String(filename || '');
  const baseName = path.basename(rawName);
  if (
    !rawName ||
    !baseName ||
    baseName !== rawName ||
    rawName.includes('..') ||
    !SAFE_DOCUMENT_FILENAME_RE.test(rawName)
  ) {
    return sendError(res, { status: 400, message: 'Invalid document path.', code: 'INVALID_DOCUMENT_PATH' });
  }

  const resolvedRoot = path.resolve(rootDir);
  const resolvedPath = path.resolve(resolvedRoot, baseName);
  if (!resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    return sendError(res, { status: 400, message: 'Invalid document path.', code: 'INVALID_DOCUMENT_PATH' });
  }

  if (!fs.existsSync(resolvedPath)) {
    return sendError(res, { status: 404, message: notFoundMessage, code: 'DOCUMENT_NOT_FOUND' });
  }

  res.set({
    'Cache-Control': 'private, no-store',
    Pragma: 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });

  return res.sendFile(resolvedPath, { cacheControl: false }, (err) => {
    if (err && !res.headersSent) next(err);
  });
}

module.exports = {
  sanitizeSellerDocumentMetadata,
  buildUploadedSellerDocuments,
  mapSellerDocumentsForStore,
  cleanupUploadedFiles,
  sendPrivateDocumentFile,
};
