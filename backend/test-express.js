// Simple Express test
const express = require('express');
const app = express();

app.get('/test', (req, res) => {
  res.json({ message: 'Express is working!' });
});

app.listen(3001, '0.0.0.0', () => {
  console.log('Test server running on port 3001');
  console.log('Try: http://localhost:3001/test');
});
