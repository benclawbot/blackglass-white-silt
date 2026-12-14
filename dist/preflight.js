// Runs independently of the module graph. If a module fails to download,
// explain why the mission is still disabled rather than spinning forever.
document.getElementById('engine').addEventListener('error',()=>{
  document.getElementById('load').hidden=true;
  document.getElementById('state').textContent='Engine unavailable. Reload to retry.';
});
