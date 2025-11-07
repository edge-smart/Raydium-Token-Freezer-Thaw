import { clusterApiUrl, Connection, Keypair } from "@solana/web3.js";

import bs58 from "bs58";
import { Raydium } from "@raydium-io/raydium-sdk-v2";

import fs from "fs";
import { DEVNET } from "./constant/constant";

const cluster = DEVNET;
// === Your wallet private key ===
const owner1 = JSON.parse(fs.readFileSync("wallet.json", "utf-8"));
const owner2 = owner1.PRIVATE_KEY;
const owner = Keypair.fromSecretKey(bs58.decode(owner2));
const connection = new Connection(clusterApiUrl(cluster), {
  commitment: "confirmed",
});
let raydiumInstance: Raydium | undefined;

export async function initSDK() {
  if (raydiumInstance) return raydiumInstance;

  raydiumInstance = await Raydium.load({
    owner,
    connection,
    cluster,
    disableFeatureCheck: true,
    blockhashCommitment: "confirmed",
  });

  return raydiumInstance;
}
