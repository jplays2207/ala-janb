// Where the game server lives. On GitHub Pages the page talks to the Render server;
// when the Render server serves the page itself, it uses its own origin ('').
window.ALA_API = window.ALA_API ?? (location.hostname.endsWith('github.io') ? 'https://ala-janb.onrender.com' : '');
