import { defineServer, defineRoom, monitor, playground } from "colyseus";
import cors from "cors";

import { MainRoom } from "./rooms/MainRoom.js";

const server = defineServer({
  rooms: {
    mainRoom: defineRoom(MainRoom),
  },

  express: (app) => {
    /**
     * Bind your custom express routes here:
     */
    app.get("/hello", (req, res) => {
      res.send("It's time to kick ass and chew bubblegum!");
    });

    if (process.env.NODE_ENV !== "production") {
      app.use("/", playground());
    }

    /**
     * Bind @colyseus/monitor
     * It is recommended to protect this route with a password.
     * Read more: https://docs.colyseus.io/tools/monitor/
     */
    app.use("/monitor", monitor());

    app.use(
      cors({
        origin: "*.sanjaytwisk.nl",
      }),
    );
  },
});

export default server;
