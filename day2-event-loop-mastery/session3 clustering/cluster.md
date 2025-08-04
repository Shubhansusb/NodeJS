🤔 Why Does Clustering Exist?
The Fundamental Limitation:

Node.js is single-threaded for JavaScript execution
Even with Worker Threads, your main HTTP handling is still on one thread
On a 4-core or 8-core machine, you're only using 1 core for serving requests

Clustering Solution:

Utilize ALL CPU cores for handling HTTP requests
Scale horizontally within the same machine
Fault isolation - if one process crashes, others continue
Zero-downtime deployments possible

CLUSTERING ARCHITECTURE

                    MASTER PROCESS
            ┌─────────────────────────────┐
            │     Load Balancer           │
            │   (Doesn't handle requests) │
            │                             │
            │  1. Spawns worker processes │
            │  2. Distributes requests    │
            │  3. Monitors workers        │
            │  4. Restarts if they crash  │
            └─────────────┬───────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        │                 │                 │
        ▼                 ▼                 ▼

┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│ WORKER PROCESS │ │ WORKER PROCESS │ │ WORKER PROCESS │
│ #1 │ │ #2 │ │ #3 │
│ │ │ │ │ │
│ Complete App │ │ Complete App │ │ Complete App │
│ Express Server │ │ Express Server │ │ Express Server │
│ All Routes │ │ All Routes │ │ All Routes │
│ Full Logic │ │ Full Logic │ │ Full Logic │
│ │ │ │ │ │
│ PID: 1001 │ │ PID: 1002 │ │ PID: 1003 │
└─────────────────┘ └─────────────────┘ └─────────────────┘



Master Process (monitors all)
├── Worker #1 (serving users normally)
├── Worker #2 💥 CRASHES (memory leak, bug, etc.)
├── Worker #3 (serving users normally)
└── Worker #4 (serving users normally)

Master immediately spawns new Worker #2
Users experience minimal disruption!




Incoming Requests:
Request A ──┐
Request B ──┼─► Master Process ──┐─► Worker #1 (least busy)
Request C ──┤ (Load Balancer) ├─► Worker #2 (available)
Request D ──┘ ├─► Worker #3 (available)
└─► Worker #4 (busy, skip)



Built-in Load Balancing Strategies:
Round Robin (default) - requests rotate between workers
IP Hash - same IP goes to same worker (session affinity)
Least Connections - send to worker with fewest active connections
