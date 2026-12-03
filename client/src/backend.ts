import "@colyseus/sdk/debug";

export const BACKEND_URL =
  window.location.href.indexOf("localhost") === -1
    ? `ws://anwb.sanjaytwisk.nl`
    : "ws://localhost:2567";

export const BACKEND_HTTP_URL =
  window.location.href.indexOf("localhost") === -1
    ? `https://anwb.sanjaytwisk.nl`
    : "http://localhost:2567";
