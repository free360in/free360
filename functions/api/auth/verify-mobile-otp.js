export async function onRequestPost() {
  return Response.json(
    {
      success: false,
      message: "Mobile OTP verification is not enabled yet."
    },
    {
      status: 503,
      headers: {
        "Cache-Control": "no-store"
      }
    }
  );
}
