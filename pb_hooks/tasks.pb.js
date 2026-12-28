// pb_hooks/tasks.pb.js
// Tasks on the NAS (PocketBase collection "aufgaben") instead of in the Apple tasks calendar.
// The logic lives in pinn-tasks.js.
//
// Routes (all signed-in only, each family only sees its own tasks):
//   GET  /api/pinn/tasks                  all tasks
//   POST /api/pinn/tasks/save        {id?, title, notes, dueDate, fromTime?, toTime?, neu?}
//                                            neu = true: notice for the bell of the rest of the family
//                                            (pinn-notices.js)
//   POST /api/pinn/tasks/done         {id, done}  -> {aufgabe, alleErledigt}
//                                            when ticking off: notification "all completed" or
//                                            a child's progress (pinn-push.js); the rest of the
//                                            family sees it under the bell (pinn-notices.js)
//   POST /api/pinn/tasks/delete         {id}   (goes to the trash, pinn-trash.js)
//   POST /api/pinn/tasks/step           {id, step, done}   tick off one step of a task
//   POST /api/pinn/tasks/photo          {id, data}   photo as data URL, "" removes it; GET ?id= reads it
//   POST /api/pinn/tasks/household-now   check/create household tasks immediately
//   GET  /api/pinn/tasks/statistics?days=30|90|365   "Who does how much?" (household, incl. rotation; ?tage= still works)
//   POST /api/pinn/tasks/reward        {memberId, titel, sterne} child wants to exchange stars ->
//                                            notification to the parents (kids' page)
//
// Schedule: once per hour (minute 7) check household tasks for all families and clean up completed ones.

cronAdd("pinnTasks", "7 * * * *", () => {
    try {
        require(`${__hooks}/pinn-tasks.js`).runCron();
    } catch (err) {
        console.log("[Tasks] Schedule error: " + err.message);
    }
});

["/api/pinn/tasks", "/api/pinn/aufgaben"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { tasks: require(`${__hooks}/pinn-tasks.js`).listAll(e.auth.getString("family")) }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { tasks: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/tasks/save", "/api/pinn/aufgaben/speichern"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        const body = require(`${__hooks}/pinn-routes.js`).input(e);
        const task = require(`${__hooks}/pinn-tasks.js`).saveTask(body, e.auth.id, e.auth.getString("family"));
        if (body && body.new) {
            try {
                require(`${__hooks}/pinn-notices.js`).taskCreated(e.auth.getString("family"), task, e.auth);
            } catch (err) {
                console.log("[Notices] " + err.message);
            }
        }
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, task: task }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/tasks/done", "/api/pinn/aufgaben/erledigt"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    try {
        const task = require(`${__hooks}/pinn-tasks.js`).setDone(e.auth.getString("family"), body.id, !!body.done, e.auth.id);
        try {
            require(`${__hooks}/pinn-notices.js`).taskDone(e.auth.getString("family"), task, e.auth, !!body.done);
        } catch (err) {
            console.log("[Notices] " + err.message);
        }
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, task: task, allDone: !!task.allDone }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.taskNotFound") }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/tasks/delete", "/api/pinn/aufgaben/loeschen"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    try {
        require(`${__hooks}/pinn-tasks.js`).removeTask(e.auth.getString("family"), body.id, e.auth);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

// Steps and photo (since 2.9.0)
routerAdd("POST", "/api/pinn/tasks/step", (e) => {
    const routes = require(`${__hooks}/pinn-routes.js`);
    const body = routes.input(e);
    try { return e.json(200, routes.answer(e, { success: true, task: require(`${__hooks}/pinn-tasks.js`).setStep(e.auth.getString("family"), body.id, body.step, !!body.done) })); }
    catch (err) { return e.json(200, routes.answer(e, { error: err.message })); }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/tasks/photo", (e) => {
    const routes = require(`${__hooks}/pinn-routes.js`);
    const body = routes.input(e);
    try { return e.json(200, routes.answer(e, { success: true, task: require(`${__hooks}/pinn-tasks.js`).setPhoto(e.auth.getString("family"), body.id, body.data) })); }
    catch (err) { return e.json(200, routes.answer(e, { error: err.message })); }
}, $apis.requireAuth("profiles"));

routerAdd("GET", "/api/pinn/tasks/photo", (e) => {
    const routes = require(`${__hooks}/pinn-routes.js`);
    e.response.header().set("Cache-Control", "no-store");
    try { return e.json(200, routes.answer(e, require(`${__hooks}/pinn-tasks.js`).photoOf(e.auth.getString("family"), String((e.requestInfo().query || {}).id || "")))); }
    catch (err) { return e.json(404, routes.answer(e, { error: err.message })); }
}, $apis.requireAuth("profiles"));

["/api/pinn/tasks/household-now", "/api/pinn/aufgaben/haushalt-jetzt"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        const r = require(`${__hooks}/pinn-tasks.js`).runHouseholdNow(e.auth.getString("family"));
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, created: r.created, busy: !!r.busy }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/tasks/statistics", "/api/pinn/aufgaben/statistik"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    let days = 30;
    try { days = Number(require(`${__hooks}/pinn-params.js`).get(e, "days")) || 30; } catch (err) { days = 30; }
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-tasks.js`).statistics(e.auth.getString("family"), days)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/tasks/reward", "/api/pinn/aufgaben/belohnung"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        const n = require(`${__hooks}/pinn-tasks.js`).notifyReward(e.auth.getString("family"), e.auth.id, require(`${__hooks}/pinn-routes.js`).input(e) || {});
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, sent: n }));
    } catch (err) {
        console.log("[Push] Belohnung: " + err.message);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false, error: err.message }));
    }
}, $apis.requireAuth("profiles")));
