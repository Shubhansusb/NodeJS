const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const express = require('express');

if (isMainThread) {
  // Main Thread - Express Server
  const app = express();
  
  app.get('/heavy-cpu', async (req, res) => {
    console.log('Starting CPU-intensive task...');
    
    try {
      const result = await runWorker({ iterations: 5000000000 });
      res.json({ 
        success: true, 
        result,
        message: 'Processed in worker thread!' 
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  
  app.get('/quick-response', (req, res) => {
    res.json({ 
      message: 'I respond immediately even while worker is busy!',
      timestamp: new Date().toISOString()
    });
  });
  
  function runWorker(data) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(__filename, { workerData: data });
      
      worker.on('message', resolve);
      worker.on('error', reject);
      worker.on('exit', (code) => {
        if (code !== 0) {
          reject(new Error(`Worker stopped with exit code ${code}`));
        }
      });
    });
  }
  
  app.listen(3000, () => {
    console.log('Server running on port 3000');
    console.log('Try: GET /heavy-cpu and GET /quick-response simultaneously!');
  });
  
} else {
  // Worker Thread - Heavy Processing
  const { iterations } = workerData;
  console.log(`Worker processing ${iterations} iterations...`);
  
  let result = 0;
  for (let i = 0; i < iterations; i++) {
    result += Math.sqrt(i);
  }
  
  parentPort.postMessage(result);
  console.log('Worker completed!');
}

