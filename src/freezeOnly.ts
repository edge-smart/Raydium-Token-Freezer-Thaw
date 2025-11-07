import {
  clusterApiUrl,
  Connection,
  Keypair,
  PublicKey,
  ComputeBudgetProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddress,
  createFreezeAccountInstruction,
} from "@solana/spl-token";
import bs58 from "bs58";
import fs from "fs";
import { TOKEN_MINT_ADDRESS, POOL_ID, DEVNET } from "./constant/constant";
const cluster = DEVNET;
// ======= Your wallet private key ======
const wallet = JSON.parse(fs.readFileSync("wallet.json", "utf-8"));
const wallet_private_key = wallet.PRIVATE_KEY;
const owner = Keypair.fromSecretKey(bs58.decode(wallet_private_key));
console.log(POOL_ID);
//========== Freeze only ===========
export async function FreezeOnly() {
  try {
    const connection = new Connection(clusterApiUrl(cluster), {
      commitment: "confirmed",
    });
    const tokenMint = new PublicKey(TOKEN_MINT_ADDRESS);
    const wallet_to_unfreeze = new PublicKey(owner.publicKey);
    const ata = await getAssociatedTokenAddress(tokenMint, wallet_to_unfreeze);
    console.log(
      "---------------------------------------- Starting freeze only -----------------------------------"
    );
    const tx = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1_000_000 }),
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
      createFreezeAccountInstruction(ata, tokenMint, owner.publicKey)
    );

    sendAndConfirmTransaction(connection, tx, [owner], {
      skipPreflight: true,
    }).then((sig) =>
      console.log(`--Successfully freeze: https://solscan.io/tx/${sig}`)
    );
  } catch (err) {
    console.log("Error", err);
  }
}
FreezeOnly();
