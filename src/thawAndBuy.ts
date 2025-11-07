import {
  clusterApiUrl,
  Connection,
  Keypair,
  PublicKey,
  ComputeBudgetProgram,
  TransactionMessage,
  VersionedTransaction,
  AddressLookupTableAccount,
} from "@solana/web3.js";
import {
  createFreezeAccountInstruction,
  getAssociatedTokenAddress,
  createThawAccountInstruction,
} from "@solana/spl-token";
import bs58 from "bs58";
import { TxVersion } from "@raydium-io/raydium-sdk-v2";
import BN from "bn.js";
import fs from "fs";
import {
  TOKEN_MINT_ADDRESS,
  DEVNET,
  POOL_ID,
  SWAP_TOKEN_AMOUNT,
} from "./constant/constant";
import { initSDK } from "./initSdk";
const cluster = DEVNET;
// ======= Your wallet private key ======
const wallet = JSON.parse(fs.readFileSync("wallet.json", "utf-8"));
const wallet_private_key = wallet.PRIVATE_KEY;
const owner = Keypair.fromSecretKey(bs58.decode(wallet_private_key));

//===========================Unfreeze and swap and freeze==============================//
export async function unfreezeAndBuy(poolId: any) {
  try {
    const connection = new Connection(clusterApiUrl(cluster), {
      commitment: "confirmed",
    });
    const raydium = await initSDK();

    const tokenMint = new PublicKey(TOKEN_MINT_ADDRESS);
    const wallet_to_unfreeze = new PublicKey(owner.publicKey);
    // const mainKp = Keypair.fromSecretKey(base58.decode(owner);
    const ata = await getAssociatedTokenAddress(tokenMint, wallet_to_unfreeze);
    //========== Thaw ===========
    const ComputUnitPriceIx = ComputeBudgetProgram.setComputeUnitPrice({
      microLamports: 1_000_000,
    });
    const ComputeUnitLimitIx = ComputeBudgetProgram.setComputeUnitLimit({
      units: 250_000,
    });
    const ThawAccountIx = createThawAccountInstruction(
      ata,
      tokenMint,
      owner.publicKey
    );
    //========= ReFreeze ==========
    const fComputUnitPriceIx = ComputeBudgetProgram.setComputeUnitPrice({
      microLamports: 1_000_000,
    });
    const fComputeUnitLimitIx = ComputeBudgetProgram.setComputeUnitLimit({
      units: 250_000,
    });
    const fFreezeAccountIx = createFreezeAccountInstruction(
      ata,
      tokenMint,
      owner.publicKey
    );
    //==================================start swap=======================================
    console.log("--Fetching pool info...", POOL_ID);
    const { poolInfo, poolKeys } = await raydium.liquidity.getPoolInfoFromRpc({
      poolId,
    });

    const amountIn = new BN(Number(SWAP_TOKEN_AMOUNT) * 1e6); //SPL token

    const { amountOut, minAmountOut } = raydium.liquidity.computeAmountOut({
      poolInfo,
      amountIn,
      mintIn: poolInfo.mintB.address,
      mintOut: poolInfo.mintA.address,
      slippage: 0.01,
    });

    console.log(
      `--Expected out: ${amountOut.toString()}, min out (after slippage): ${minAmountOut.toString()}`
    );

    const { transaction, extInfo, execute } = await raydium.liquidity.swap({
      poolInfo,
      poolKeys,
      amountIn,
      amountOut: minAmountOut,
      fixedSide: "in",
      inputMint: poolInfo.mintB.address,
      txVersion: TxVersion.V0,
    });
    //==================== add swap transaction on unfreeze transaction =================
    const luts = await Promise.all(
      transaction.message.addressTableLookups.map((acc) =>
        connection.getAddressLookupTable(acc.accountKey)
      )
    );

    const addressLookupTableAccounts = luts
      .map((lut) => lut.value)
      .filter((val) => val !== null) as AddressLookupTableAccount[];

    const messageV0 = TransactionMessage.decompile(transaction.message, {
      addressLookupTableAccounts,
    });
    messageV0.instructions.unshift(
      ComputeUnitLimitIx,
      ComputUnitPriceIx,
      ThawAccountIx
    );
    messageV0.instructions.push(fFreezeAccountIx);
    const blockhash = await connection.getLatestBlockhash();

    messageV0.recentBlockhash = blockhash.blockhash;

    const compiled = messageV0.compileToV0Message(addressLookupTableAccounts);
    const finalTx = new VersionedTransaction(compiled);
    finalTx.sign([owner]);

    // Send and confirm
    const signature = await connection.sendTransaction(finalTx, {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });
    console.log("--Transaction sent:", signature);

    const confirmation = await connection.confirmTransaction(
      signature,
      "confirmed"
    );
    console.log("--Confirmation:", confirmation);
  } catch (e: any) {
    console.error("❌ Error in unfreezeAndBuy:", e);
    if ("logs" in e) {
      console.error("Logs:", e.logs);
    } else if ("transactionLogs" in e) {
      console.error("Simulation logs:", e.transactionLogs);
    }
  }
}

unfreezeAndBuy(POOL_ID);
