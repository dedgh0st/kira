// Do not forward workspace query parameters to the public documentation site.
export function GET() {
  return Response.redirect("https://docs.kira.andrewvirya.me/", 307);
}
