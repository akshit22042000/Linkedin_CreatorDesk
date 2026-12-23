export default function Suspended() {
  return <main className="auth-wrap stack"><h1>Account suspended</h1><p>Your account is suspended. Contact support@creatordesk.example to appeal.</p><form action="/api/auth/logout" method="post"><button className="btn btn-secondary">Log out</button></form></main>;
}
