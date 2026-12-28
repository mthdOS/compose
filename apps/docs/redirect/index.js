// Sends design.method.computer to the same path on compose.method.computer.
export default {
  fetch(request) {
    const url = new URL(request.url);
    return Response.redirect(`https://compose.method.computer${url.pathname}${url.search}`, 301);
  },
};
