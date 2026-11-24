/**
 * Files picked in the prompt box, kept by name until a run takes them: the
 * chat only carries names and sizes, an upload needs the files.
 */
const kept = new Map<string, File>()

export const keepFile = (file: File) => kept.set(file.name, file)

export const takeFiles = (names: string[]) =>
  names.flatMap((name) => {
    const file = kept.get(name)
    kept.delete(name)
    return file ? [file] : []
  })
