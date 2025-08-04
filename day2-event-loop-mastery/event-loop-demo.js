const fs = require('fs');

console.log('=== Event Loop Phases Demo ===');

// 1. TIMERS Phase
setTimeout(() => console.log('Timer: setTimeout 0ms'), 0);
setTimeout(() => console.log('Timer: setTimeout 1ms'), 1);

// 2. I/O Callbacks Phase  
fs.readFile(__filename, () => {
  console.log('I/O: File read complete');
  
  // 3. POLL Phase - Inside I/O callback
  setTimeout(() => console.log('Timer: Inside I/O callback'), 0);
  
  // 4. CHECK Phase
  setImmediate(() => console.log('Check: setImmediate inside I/O'));
});

// 5. CHECK Phase
setImmediate(() => console.log('Check: setImmediate outside I/O'));

// 6. Microtasks (highest priority)
process.nextTick(() => console.log('NextTick: Highest priority'));
Promise.resolve().then(() => console.log('Promise: Microtask'));

// Synchronous code (runs first)
console.log('Sync: This runs first');
