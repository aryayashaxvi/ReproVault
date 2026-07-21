export default name => `${Date.now()}-${name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-120)}`;
