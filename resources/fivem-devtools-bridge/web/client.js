window.addEventListener("message", (event) => {
  if (event.data?.type === "session")
    window.fivemDevtoolsSession = event.data.session;
});

fetch(`https://${GetParentResourceName()}/ready`, {
  method: "POST",
  body: "{}",
});
