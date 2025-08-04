const cluster = require('cluster');
const express = require('express');
const os = require('os');

const numCPUs = os.cpus().length;
const PORT = process.env.PORT || 3000;

if (cluster.isMaster) {
    console.log('logging cluster.isMaster ', cluster.isMaster)
     console.log('logging cluster ', cluster)
  // ====================================
  // MASTER PROCESS - The Load Balancer
  // ====================================
  
  console.log(`🎯 Master process ${process.pid} is running`);
  console.log(`💻 System has ${numCPUs} CPU cores`);
  console.log(`🚀 Spawning ${numCPUs} worker processes...`);
  
  // Keep track of workers for monitoring
  const workers = {};
  let workerMessageId = 0;
  
  // Spawn workers for each CPU core
  for (let i = 0; i < numCPUs; i++) {
    const worker = cluster.fork();
    workers[worker.id] = {
      process: worker,
      requests: 0,
      errors: 0,
      responseTime: [],
      startTime: Date.now()
    };
    
    console.log(`👷 Worker ${worker.id} started (PID: ${worker.process.pid})`);
  }
  
  // Handle worker messages (health reports, metrics, etc.)
  cluster.on('message', (worker, message) => {
    const workerStats = workers[worker.id];
    
    if (message.type === 'REQUEST_COMPLETED') {
      workerStats.requests++;
      workerStats.responseTime.push(message.responseTime);
      
      // Keep only last 100 response times for average calculation
      if (workerStats.responseTime.length > 100) {
        workerStats.responseTime.shift();
      }
    }
    
    if (message.type === 'ERROR_OCCURRED') {
      workerStats.errors++;
      console.log(`⚠️  Worker ${worker.id} reported error: ${message.error}`);
    }
    
    if (message.type === 'HEALTH_CHECK') {
      console.log(`💓 Worker ${worker.id} health: Memory ${Math.round(message.memory.heapUsed/1024/1024)}MB, Uptime ${message.uptime}s`);
    }
  });
  
  // Handle worker crashes and restart them
  cluster.on('exit', (worker, code, signal) => {
    const wasKilled = worker.exitedAfterDisconnect === false;
    
    if (wasKilled) {
      console.log(`💥 Worker ${worker.id} (PID: ${worker.process.pid}) CRASHED!`);
      console.log(`🔄 Restarting crashed worker...`);
      
      // Create replacement worker
      const newWorker = cluster.fork();
      workers[newWorker.id] = {
        process: newWorker,
        requests: 0,
        errors: 0,
        responseTime: [],
        startTime: Date.now()
      };
      
      // Remove crashed worker from tracking
      delete workers[worker.id];
      
      console.log(`✅ New worker ${newWorker.id} spawned (PID: ${newWorker.process.pid})`);
    } else {
      console.log(`👋 Worker ${worker.id} disconnected gracefully`);
    }
  });
  
  // Master dashboard - show cluster stats every 10 seconds
  setInterval(() => {
    console.log('\n📊 === CLUSTER PERFORMANCE DASHBOARD ===');
    console.log(`🕒 ${new Date().toLocaleTimeString()}`);
    
    Object.keys(workers).forEach(workerId => {
      const worker = workers[workerId];
      const avgResponseTime = worker.responseTime.length > 0 
        ? Math.round(worker.responseTime.reduce((a, b) => a + b, 0) / worker.responseTime.length)
        : 0;
      const uptime = Math.round((Date.now() - worker.startTime) / 1000);
      
      console.log(`Worker ${workerId}: ${worker.requests} requests, ${avgResponseTime}ms avg, ${worker.errors} errors, ${uptime}s uptime`);
    });
    console.log('=========================================\n');
  }, 10000);
  
  // Graceful shutdown handling
  process.on('SIGTERM', () => {
    console.log('🛑 Master received SIGTERM, shutting down cluster gracefully...');
    
    Object.keys(workers).forEach(workerId => {
      workers[workerId].process.disconnect();
    });
  });
  
  // Rolling restart command (simulate zero-downtime deployment)
  process.on('SIGUSR2', () => {
    console.log('🔄 Rolling restart initiated...');
    const workerIds = Object.keys(workers);
    
    let index = 0;
    const restartNext = () => {
      if (index >= workerIds.length) {
        console.log('✅ Rolling restart completed!');
        return;
      }
      
      const workerId = workerIds[index];
      const worker = workers[workerId];
      
      console.log(`🔄 Restarting worker ${workerId}...`);
      
      // Gracefully disconnect worker
      worker.process.disconnect();
      
      // After disconnect, spawn new worker
      setTimeout(() => {
        const newWorker = cluster.fork();
        workers[newWorker.id] = {
          process: newWorker,
          requests: 0,
          errors: 0,
          responseTime: [],
          startTime: Date.now()
        };
        
        delete workers[workerId];
        index++;
        
        // Continue with next worker after 3 seconds
        setTimeout(restartNext, 3000);
      }, 2000);
    };
    
    restartNext();
  });
  
} else {
  // ====================================
  // WORKER PROCESS - Full Application
  // ====================================
  
  const app = express();
  const workerId = cluster.worker.id;
  const workerPid = process.pid;
  
  console.log(`🔧 Worker ${workerId} (PID: ${workerPid}) starting application...`);
  
  // Middleware to track request metrics
  app.use((req, res, next) => {
    req.startTime = process.hrtime.bigint();
    
    res.on('finish', () => {
      const endTime = process.hrtime.bigint();
      const responseTime = Number(endTime - req.startTime) / 1000000; // Convert to ms
      
      // Send metrics to master
      process.send({
        type: 'REQUEST_COMPLETED',
        responseTime: responseTime,
        method: req.method,
        url: req.url,
        statusCode: res.statusCode
      });
    });
    
    next();
  });
  
  // Routes that demonstrate different behaviors
  
  // Quick response - shows load balancing
  app.get('/', (req, res) => {
    res.json({
      message: `Hello from Worker ${workerId}!`,
      pid: workerPid,
      timestamp: new Date().toISOString(),
      uptime: Math.round(process.uptime())
    });
  });
  
  // CPU-intensive task (simulates real work)
  app.get('/heavy-work', (req, res) => {
    const iterations = parseInt(req.query.iterations) || 100000000;
    console.log(`🔥 Worker ${workerId} starting heavy work: ${iterations} iterations`);
    
    const startTime = Date.now();
    let result = 0;
    
    // CPU-intensive loop
    for (let i = 0; i < iterations; i++) {
      result += Math.sqrt(i);
      
      if (i % 1000000 === 0) {
        // Quick yield
      }
    }
    
    const duration = Date.now() - startTime;
    console.log(`✅ Worker ${workerId} completed heavy work in ${duration}ms`);
    
    res.json({
      workerId: workerId,
      pid: workerPid,
      result: Math.round(result),
      iterations: iterations,
      duration: `${duration}ms`,
      message: `Heavy work completed by worker ${workerId}`
    });
  });
  
  // Endpoint that randomly crashes (demonstrates fault tolerance)
  app.get('/chaos', (req, res) => {
    const shouldCrash = Math.random() < 0.5; // 30% chance to crash
    
    if (shouldCrash) {
      console.log(`💥 Worker ${workerId} is about to crash!`);
      
      process.send({
        type: 'ERROR_OCCURRED',
        error: 'Intentional chaos crash'
      });
      
      // Simulate crash after sending response
      setTimeout(() => {
        process.exit(1); // Crash!
      }, 100);
      
      res.json({
        workerId: workerId,
        pid: workerPid,
        message: 'This worker is about to crash! 💥',
        warning: 'Check console for crash recovery'
      });
    } else {
      res.json({
        workerId: workerId,
        pid: workerPid,
        message: 'Lucky! This worker survived the chaos test 🍀'
      });
    }
  });
  
  // Health check endpoint
  app.get('/health', (req, res) => {
    const memoryUsage = process.memoryUsage();
    const healthData = {
      workerId: workerId,
      pid: workerPid,
      uptime: Math.round(process.uptime()),
      memory: {
        rss: `${Math.round(memoryUsage.rss / 1024 / 1024)} MB`,
        heapTotal: `${Math.round(memoryUsage.heapTotal / 1024 / 1024)} MB`,
        heapUsed: `${Math.round(memoryUsage.heapUsed / 1024 / 1024)} MB`,
        external: `${Math.round(memoryUsage.external / 1024 / 1024)} MB`
      },
      cpuUsage: process.cpuUsage(),
      timestamp: new Date().toISOString()
    };
    
    // Send health data to master for monitoring
    process.send({
      type: 'HEALTH_CHECK',
      memory: memoryUsage,
      uptime: process.uptime()
    });
    
    res.json(healthData);
  });
  
  // Cluster stats endpoint
  app.get('/cluster-stats', (req, res) => {
    res.json({
      totalWorkers: Object.keys(cluster.workers).length,
      currentWorker: {
        id: workerId,
        pid: workerPid
      },
      masterPid: process.ppid,
      systemInfo: {
        cpuCores: numCPUs,
        platform: process.platform,
        nodeVersion: process.version,
        arch: process.arch
      }
    });
  });
  
  // Error handling middleware
  app.use((error, req, res, next) => {
    console.error(`❌ Error in worker ${workerId}:`, error);
    
    process.send({
      type: 'ERROR_OCCURRED',
      error: error.message
    });
    
    res.status(500).json({
      error: 'Internal server error',
      workerId: workerId,
      timestamp: new Date().toISOString()
    });
  });
  
  // Start the server
  const server = app.listen(PORT, () => {
    console.log(`✅ Worker ${workerId} listening on port ${PORT} (PID: ${workerPid})`);
  });
  
  // Graceful shutdown handling
  process.on('SIGTERM', () => {
    console.log(`🛑 Worker ${workerId} received SIGTERM, shutting down gracefully...`);
    
    server.close(() => {
      console.log(`👋 Worker ${workerId} shut down gracefully`);
      process.exit(0);
    });
  });
  
  // Handle uncaught exceptions
  process.on('uncaughtException', (error) => {
    console.error(`💥 Uncaught exception in worker ${workerId}:`, error);
    process.send({
      type: 'ERROR_OCCURRED',
      error: `Uncaught: ${error.message}`
    });
    process.exit(1);
  });
}
