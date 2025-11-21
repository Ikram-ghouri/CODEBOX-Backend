const express = require('express');
const multer = require('multer');
const path = require('path');
const { uploadFile, downloadFile, listFiles, updateFile } = require('../controllers/fileControllers');
// Support both default-function and named export styles for auth middleware (plays nice with Jest mocks)
const authModule = require('../middleware/authMiddleware');
const auth = typeof authModule === 'function' ? authModule : authModule.authMiddleware;

const router = express.Router();
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/'); // Ensure this directory exists or create it
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage });

// Routes
router.post('/upload', auth, upload.single('file'), uploadFile);
router.get('/download/:id', auth, downloadFile);
router.get('/list', auth, listFiles);
router.put('/update/:id', auth, upload.single('file'), updateFile);

module.exports = router;
