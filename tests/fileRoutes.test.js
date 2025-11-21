const request = require('supertest');
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const fileRoutes = require('../routes/fileRoutes');
const authMiddleware = require('../middleware/authMiddleware');

const app = express();
app.use(express.json());

// Mock auth middleware to bypass authentication for testing
jest.mock('../middleware/authMiddleware', () => (req, res, next) => next());

app.use('/api/files', fileRoutes);

describe('File Routes', () => {
  let uploadedFileId;

  it('should upload a file', async () => {
    const res = await request(app)
      .post('/api/files/upload')
      .attach('file', path.join(__dirname, 'testfile.txt'))
      .field('projectId', '507f1f77bcf86cd799439011');

    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty('file');
    expect(res.body.file).toHaveProperty('filename');
    uploadedFileId = res.body.file._id;
  });

  it('should list files for a project', async () => {
    const res = await request(app)
      .get('/api/files/list')
      .query({ projectId: '507f1f77bcf86cd799439011' });

    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('should download a file', async () => {
    if (!uploadedFileId) {
      return;
    }
    const res = await request(app)
      .get(`/api/files/download/${uploadedFileId}`);

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
  });
});
