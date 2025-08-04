const express = require("express");
const cluster = require("cluster");

if (cluster.isMaster) {
  for (let i = 0; i < 2; i++) {
    const worker = cluster.fork();
    console.log(
      ` worker id ${worker.id} created a worker with process id ${worker.process.pid}`
    );
  }

  cluster.on("exit", (worker, code, signal) => {
    console.log(
      `worker ${worker.id} with process id ${worker.process.pid} died`
    );
    if (code == 1 && !worker.exitedAfterDisconnect) {
      console.log("reastarting crashed server");
      const newWorker = cluster.fork();
      console.log(
        `new worker spawnned with worker id: ${newWorker.id} and process id : ${newWorker.process.pid}`
      );
    }
  });

  setInterval(() => {
    console.log(`master requesting the health check to all the workers `);

    if (cluster.workers) {
      Object.values(cluster.workers).forEach((worker) => {
        worker.send({ type: "HEALTH_CHECK" });
      });
    }
  }, 10000);

  cluster.on("message", (worker, message) => {
    console.log(`Master: Health report from Worker ${worker.id}:`);
    console.log(
      `  Memory: ${Math.round(message.data.memory.heapUsed / 1024 / 1024)}MB`
    );
    console.log(`  Uptime: ${Math.round(message.data.uptime)}s`);
  });
} else {
  const app = express();

  //cluster-status
  app.get("/health-status", (req, res) => {
    res.status(200).json({
      currentWorkers: {
        currentWorker: {
          id: cluster.worker.id,
          pid: process.pid,
          uptime: process.uptime(),
          memoryUsage: process.memoryUsage(),
        },
        clusterInforamtion: {
          totalWorkers: Object.keys(cluster.workers).length,
          MasterPid: process.ppid,
        },
      },
    });
  });

  //health endpoint
  app.get("/health", (req, res) => {
    const memUsage = process.memoryUsage();

    res.status(200).json({
      status: "healthy",
      worker: {
        id: cluster.worker.id,
        pid: process.pid,
        uptime: Math.round(process.uptime()) + " seconds",
      },
      memory: {
        rss: Math.round(memUsage.rss / 1024 / 1024) + " MB",
        heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024) + " MB",
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Performance Monitoring middleware
  app.use((req, res, next) => {
    const startTime = Date.now();

    res.on("finish", () => {
      const duration = Date.now() - startTime;
      console.log(
        `${req.url} was taken by worker: ${cluster.worker.id}, pid: ${cluster.worker.process.pid} and took ${duration} ms to execute`
      );
    });

    next();
  });

  app.get("/", (req, res) => {
    res.status(200).json({
      message: "hello white",
      process: process.pid,
      worker: cluster.worker.id,
      timeStamp: new Date().toISOString(),
    });
  });

  app.get("/heavy-task", (req, res) => {
    const startTime = Date.now();
    const iterations = 9999999999 || parseInt(req.query.iterations);

    let result = 0;

    for (let i = 0; i < iterations; i++) {
      result += Math.sqrt(i);
    }

    const duration = Date.now() - startTime;

    res.status(200).send({
      duration: duration + "ms",
      handledByWorker: cluster.worker.id,
      result: result,
      process: process.pid,
    });
  });

  app.get("/cluster-status", (req, res) => {
    console.log(cluster);
    res.status(200).json({
      workerInfo: {
        handledByWorker: cluster.worker.id,
        Pid: process.pid,
      },
      clusterInfo: {
        totalWorkers: Object.keys(cluster.worker).length,
        message: "hey",
      },
    });
  });

  app.get("/crash", (req, res) => {
    const shouldCrash = Math.random() < 0.5;

    if (shouldCrash) {
      //simulating the crash
      res.status(500).json({
        crashed: true,
        workerKilled: cluster.worker.id,
        message: "This worker is crashing! Watch the recovery...",
      });
      process.exit(1);
    } else {
      res.status(200).json({
        message: "congrats, the worker survived",
      });
    }
  });

  process.on("SIGTERM", () => {
    console.log(
      `worker ${worker.id} received the SIGTERM, so shutting down server gracefully `
    );

    server.close(() => {
      console.log(
        `worker ${worker.id} shutting down all the server gracefully`
      );
      process.exit(0); //0 is graceful shutdown code
    });

    //if the graceful shutdown doesn't work then forceful shutdown.
    setTimeout(() => {
      process.exit(1);
    }, 10000);
  });

  process.on("message", (msg) => {
    if (msg.type === "HEALTH_CHECK") {
      console.log(`Worker ${cluster.worker.id}: Received health check request`);

      process.send({
        type: "HEALTH_RESPONSE",
        data: {
          workerId: cluster.worker.id,
          pid: process.pid,
          memory: process.memoryUsage(),
          uptime: process.uptime(),
          timestamp: new Date().toISOString(),
        },
      });
    }
  });

  app.listen(3000, () => {
    console.log("server is running on port 3000 with worker :", process.pid);
  });
}
