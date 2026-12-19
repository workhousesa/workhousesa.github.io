// Address of the job board service (Cloudflare). For testing on this computer only, a different
// address can be set with localStorage.jobsApi.
window.JOBS_API = (location.hostname === 'localhost' && localStorage.getItem('jobsApi'))
  || 'https://workers-home.megabitzco.workers.dev';
