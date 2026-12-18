/* pinn. – database schema at start (pb_hooks/schema.pb.js, since 1.110.0)
   Takes over the files in pb_data with former names (pinn-datafiles.js), then runs the pending steps of the
   versioned migrations in pinn-schema.js. Other start-up handlers call
   ensureCurrent() themselves as well, so the steps always run before them, whatever the file order. */

onBootstrap((e) => {
    e.next();
    // files in pb_data with former (German) names get their English names first (since 2.0.0, pinn-datafiles.js)
    try {
        require(`${__hooks}/pinn-datafiles.js`).adoptAll();
    } catch (err) {
        console.log("[Data files] Start failed: " + err.message);
    }
    try {
        require(`${__hooks}/pinn-schema.js`).ensureCurrent();
    } catch (err) {
        console.log("[Schema] Start failed: " + err.message);
    }
});
