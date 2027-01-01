import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { Encrypter } from "age-encryption";
import { copyWorkspace, stage, validateCopy } from "../scripts/snapshot.mts";

let busy = false;
export async function encryptedBackup(passphrase: string) {
  if (busy) return;
  busy = true;
  try {
    const { file, tmp, dispose } = stage();
    try {
      await copyWorkspace(file, tmp);
      validateCopy(tmp);
      const age = new Encrypter();
      age.setPassphrase(passphrase);
      const stream = createReadStream(tmp);
      stream.once("close", dispose);
      try {
        return await age.encrypt(Readable.toWeb(stream) as ReadableStream<Uint8Array>);
      } catch (error) {
        stream.destroy();
        throw error;
      }
    } catch (error) {
      dispose();
      throw error;
    }
  } finally {
    busy = false;
  }
}
