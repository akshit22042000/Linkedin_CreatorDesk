// Design-bundle stand-in for the upload helper: previews have no backend to send files to.
export async function sendFiles(fd: FormData) { return { fd }; }
