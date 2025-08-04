const { Worker, isMainThread, workerData } = require('worker_threads');
const express = require('express');
const path = require('path');

if (isMainThread) {
 
  console.log('Main thread starting...');
  const app = express();
  
 
  app.use((req, res, next) => {
    req.startTime = process.hrtime.bigint();
    res.on('finish', () => {
      const duration = Number(process.hrtime.bigint() - req.startTime) / 1000000;
      console.log(`${req.method} ${req.url} - ${duration.toFixed(2)}ms - PID: ${process.pid}`);
    });
    next();
  });
  
 
  app.get('/heavy-cpu', async (req, res) => {
    console.log('📊 Starting CPU-intensive task in worker...');
    
    try {
      const iterations = parseInt(req.query.iterations) || 2000000000;
      const result = await runWorker({ 
        task: 'HEAVY_CALCULATION',
        iterations: iterations 
      });
      
      res.json({ 
        success: true, 
        result: result.value,
        workerPid: result.workerPid,
        mainPid: process.pid,
        processingTime: result.processingTime,
        message: 'Processed in worker thread - main thread stayed responsive!' 
      });
    } catch (error) {
      console.error('❌ Worker error:', error.message);
      res.status(500).json({ 
        success: false, 
        error: error.message 
      });
    }
  });
  
  // QUICK RESPONSE - Main Thread
  app.get('/quick-response', (req, res) => {
    res.json({ 
      message: '⚡ I respond immediately even while worker is busy!',
      timestamp: new Date().toISOString(),
      mainPid: process.pid,
      uptime: `${process.uptime().toFixed(2)}s`
    });
  });
  
  // SERVER STATUS
  app.get('/status', (req, res) => {
    res.json({
      mainThread: {
        pid: process.pid,
        memory: process.memoryUsage(),
        uptime: process.uptime(),
        cpuUsage: process.cpuUsage()
      },
      system: {
        platform: process.platform,
        nodeVersion: process.version,
        cpuCores: require('os').cpus().length
      }
    });
  });
  
  // BLOCKING TASK - For Comparison (DON'T USE IN PRODUCTION!)
  app.get('/blocking-heavy', (req, res) => {
    console.log('🚫 Starting BLOCKING task in main thread...');
    const startTime = process.hrtime.bigint();
    
    let result = 0;
    console.log('req.query', req.query)
    const iterations = parseInt(req.query.iterations) || 2000000000;
    
    // This BLOCKS the entire server!
    for (let i = 0; i < iterations; i++) {
      result += Math.sqrt(i);
    }
    
    const endTime = process.hrtime.bigint();
    const duration = Number(endTime - startTime) / 1000000;
    
    res.json({
      success: true,
      result,
      processingTime: `${duration.toFixed(2)}ms`,
      warning: 'This blocked the entire server!',
      mainPid: process.pid
    });
  });
  
  // Worker management function
  function runWorker(data) {
    return new Promise((resolve, reject) => {
      console.log('🔄 Spawning worker thread...');
      const worker = new Worker(__filename, { workerData: data });
      
      // Timeout protection (15 seconds)
      const timeout = setTimeout(() => {
        console.log('⏰ Worker timeout - terminating...');
        worker.terminate();
        reject(new Error('Worker timeout after 15 seconds'));
      }, 15000);
      
      // Success handler
      worker.on('message', (result) => {
        clearTimeout(timeout);
        console.log('✅ Worker completed successfully');
        worker.terminate(); // Clean shutdown
        resolve(result);
      });
      
      // Error handler
      worker.on('error', (error) => {
        clearTimeout(timeout);
        console.error('❌ Worker error:', error);
        worker.terminate();
        reject(new Error(`Worker error: ${error.message}`));
      });
      
      // Exit handler
      worker.on('exit', (code) => {
        clearTimeout(timeout);
        if (code !== 0) {
          console.error(`❌ Worker exited with code ${code}`);
          reject(new Error(`Worker stopped with exit code ${code}`));
        }
      });
    });
  }
  
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`🌟 Server running on port ${PORT}`);
    console.log(`📊 Main thread PID: ${process.pid}`);
    console.log('\n🧪 Test endpoints:');
    console.log(`   GET http://localhost:${PORT}/heavy-cpu`);
    console.log(`   GET http://localhost:${PORT}/quick-response`);
    console.log(`   GET http://localhost:${PORT}/blocking-heavy`);
    console.log(`   GET http://localhost:${PORT}/status`);
  });

} else {
  // WORKER THREAD - Heavy Processing
  const { task, iterations } = workerData;
  const { parentPort } = require('worker_threads');
  
  console.log(`🔧 Worker thread started - PID: ${process.pid}`);
  console.log(`📋 Task: ${task}, Iterations: ${iterations}`);
  
  const startTime = process.hrtime.bigint();
  
  if (task === 'HEAVY_CALCULATION') {
    let result = 0;
    let progress = 0;
    
    const progressInterval = Math.floor(iterations / 10);
    
    for (let i = 0; i < iterations; i++) {
      result += Math.sqrt(i * Math.random());
      
      if (i % progressInterval === 0) {
        progress = Math.floor((i / iterations) * 100);
        console.log(`🔄 Worker progress: ${progress}%`);
      }
      
      // Yield control occasionally - FIXED: Remove await
      if (i % 1000000 === 0) {
        // Use setImmediate without await in worker context
        setImmediate(() => {});
      }
    }
    
    const endTime = process.hrtime.bigint();
    const processingTime = Number(endTime - startTime) / 1000000;
    
    console.log(`✅ Worker completed: ${processingTime.toFixed(2)}ms`);
    
    parentPort.postMessage({
      value: result,
      workerPid: process.pid,
      processingTime: `${processingTime.toFixed(2)}ms`,
      iterations: iterations
    });
  }
}
