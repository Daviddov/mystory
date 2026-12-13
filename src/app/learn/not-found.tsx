import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ maxWidth: "32rem", margin: "4rem auto", padding: "0 1rem" }}>
      <h1>הדף לא נמצא</h1>
      <p>אולי הספר הוסר, או שהקישור לא שלם.</p>
      <Link href="/learn/learn">חזרה למדף הספרים</Link>
    </main>
  );
}
