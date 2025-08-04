const express = require('express');
const app = express();

app.use(express.json());

// Bug #1: Async function without proper error handling
async function fetchUserData(userId) {
  // Simulating database delay
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  if (userId === '123') {
    return { id: userId, name: 'Pink', role: 'developer' };
  }
  
  // Bug: This will cause unhandled rejection
  throw new Error('User not found');
}

// Bug #2: Missing await keyword
app.get('/user/:id', async (req, res) => {

    try{
    const userId = req.params.id;
     console.log('Fetching user:', userId);
    const userData = await fetchUserData(userId);
    res.json({ success: true, data: userData });
    }
    catch(err){
        if(err.message ==='USER_NOT_FOUND'){
            return res.status(404).json({success: false, message: 'User not found'})
        }
        else res.status(404).json({success: false, message: err.message});
    }
   
  
});

// Bug #3: Synchronous operation blocking event loop
app.get('/heavy-task', (req, res) => {
  let result = 0;
  
  // Debug Point 3: Set breakpoint here
  for (let i = 0; i < 1000000000; i++) {
    result += i;
  }
  
  res.json({ result });
});

app.get('/heavy-task',(req,res)=>{
    return new Promise((resolve)=>{
    let result=0;
    let batchSize = 1000000;
    let i = 0;

    const processBatch=()=>{
      const end = Math.min(i+batchSize, 1000000000);
      for(; i<end; i++){
        result += i;
      }

      if(i < 1000000000){
        setImmediate(processBatch); 
      } else {
        resolve(result);
      }
    }

    

        



    })
})

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
