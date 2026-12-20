export default {
  async fetch() {
    return new Response(JSON.stringify({ status: "ready" }), {
      headers: { "content-type": "application/json; charset=utf-8" }
    });
  }
};
