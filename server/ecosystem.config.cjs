const os = require('os');
 
module.exports = {
    apps: [{
        name: "roadraiders",
        script: 'build/index.js',
        time: true,
        watch: false,
        instances: os.cpus().length,
        exec_mode: 'fork',        // IMPORTANT: DO NOT use 'cluster' mode.
        wait_ready: true,
    }],
};
