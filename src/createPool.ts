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
  NATIVE_MINT,
  createFreezeAccountInstruction,
  getOrCreateAssociatedTokenAccount,
} from "@solana/spl-token";
import bs58 from "bs58";
import {
  Raydium,
  DEVNET_PROGRAM_ID,
  MARKET_STATE_LAYOUT_V3,
  TxVersion,
} from "@raydium-io/raydium-sdk-v2";
import BN from "bn.js";
import fs from "fs";
import {
  DEVNET,
  CREATE_POOL_SOL_AMOUNT,
  CREATE_POOL_TOKEN_AMOUNT,
} from "./constant/constant";
import { tokenMint } from "./tokenMint";
import { initSDK } from "./initSdk";
const cluster = DEVNET;

// === Your custom token mint address ===
// const quoteMint = new PublicKey(TOKEN_MINT_ADDRESS); // killer token in my phantom wallet

// ======= Your wallet private key ======
const wallet = JSON.parse(fs.readFileSync("wallet.json", "utf-8"));
const wallet_private_key = wallet.PRIVATE_KEY;
const owner = Keypair.fromSecretKey(bs58.decode(wallet_private_key));

const connection = new Connection(clusterApiUrl(cluster), {
  commitment: "confirmed",
});

let raydiumInstance: Raydium | undefined;

//============SDK init===============
const initSdk = initSDK();
//============ create market ============
const createMarket = async (quoteMint: any) => {
  const raydium = await initSdk;
  const { execute, extInfo } = await raydium.marketV2.create({
    baseInfo: {
      mint: NATIVE_MINT,
      decimals: 9,
    },
    quoteInfo: {
      mint: quoteMint,
      decimals: 6,
    },
    lotSize: 1,
    tickSize: 0.01,
    dexProgramId: DEVNET_PROGRAM_ID.OPEN_BOOK_PROGRAM,
    txVersion: TxVersion.V0,
  });
  /*       //   It can be used //  
const createMarketInstruments = await MarketV2.makeCreateMarketInstructionSimple({
    connection,
    wallet: input.wallet.publicKey,
    baseInfo: input.baseToken,
    quoteInfo: input.quoteToken,
    lotSize: 1, // default 1
    tickSize: 0.01, // default 0.01
    dexProgramId: PROGRAMIDS.OPENBOOK_MARKET,
    makeTxVersion,
  })
*/
  console.log("--Sending create market tx...");
  const txResult = await execute({ sequentially: true });
  console.log("--Market txIds:", txResult.txIds);

  // Confirm last tx
  await connection.confirmTransaction(
    txResult.txIds[txResult.txIds.length - 1],
    "finalized"
  );

  return extInfo.address.marketId;
};
//==============  create pool ================
export async function createPool() {
  try {
    const TOKEN_MINT_ADDRESS = await tokenMint();
    const raydium = await initSdk;
    const marketId = await createMarket(TOKEN_MINT_ADDRESS);

    console.log("Market created:", marketId.toBase58());

    // Fetch market account info
    const marketAccountInfo = await connection.getAccountInfo(marketId);
    if (!marketAccountInfo)
      throw new Error("Market account not found after confirmation");

    const decodedMarket = MARKET_STATE_LAYOUT_V3.decode(marketAccountInfo.data);

    const baseMint = new PublicKey(decodedMarket.baseMint);
    const quoteMintAddr = new PublicKey(decodedMarket.quoteMint);

    const baseMintInfo = await raydium.token.getTokenInfo(baseMint);
    const quoteMintInfo = await raydium.token.getTokenInfo(quoteMintAddr);

    const ata = await getOrCreateAssociatedTokenAccount(
      connection,
      owner, // a signer Keypair
      new PublicKey(quoteMintAddr), // mint address
      new PublicKey(owner.publicKey) // owner of ATA
    );

    const computPriceIx = ComputeBudgetProgram.setComputeUnitPrice({
      microLamports: 1_000_000,
    });
    const computBugIx = ComputeBudgetProgram.setComputeUnitLimit({
      units: 200_000,
    });
    const creatFreezeIx = createFreezeAccountInstruction(
      ata.address,
      quoteMintAddr,
      owner.publicKey
    );
    const { transaction, execute, extInfo } =
      await raydium.liquidity.createPoolV4({
        programId: DEVNET_PROGRAM_ID.AMM_V4,
        marketInfo: {
          marketId,
          programId: DEVNET_PROGRAM_ID.OPEN_BOOK_PROGRAM,
        },
        baseMintInfo: {
          mint: baseMint,
          decimals: baseMintInfo.decimals,
        },
        quoteMintInfo: {
          mint: quoteMintAddr,
          decimals: quoteMintInfo.decimals,
        },
        baseAmount: new BN(Number(CREATE_POOL_SOL_AMOUNT) * 1e9),
        quoteAmount: new BN(Number(CREATE_POOL_TOKEN_AMOUNT) * 1e6),
        startTime: new BN(0),
        ownerInfo: {
          useSOLBalance: true,
        },
        associatedOnly: false,
        txVersion: TxVersion.V0,
        feeDestinationId: DEVNET_PROGRAM_ID.FEE_DESTINATION_ID,
      });
    //======================add Ix==============================
    // const { txId } = await execute({ sendAndConfirm: true });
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
    messageV0.instructions.unshift(computPriceIx, computBugIx);
    messageV0.instructions.push(creatFreezeIx);

    const blockhash = await connection.getLatestBlockhash();

    messageV0.recentBlockhash = blockhash.blockhash;

    const tx = new VersionedTransaction(
      messageV0.compileToV0Message(addressLookupTableAccounts)
    );
    tx.sign([owner]);

    // ======= Send and confirm ======
    const signature = await connection.sendTransaction(tx, {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });
    console.log("--Transaction sent:", signature);

    const confirmation = await connection.confirmTransaction(
      signature,
      "confirmed"
    );
    console.log("--Confirmation:", confirmation);
    console.log("--AMM pool is created and frozen:", tx);
    console.log(
      "Pool keys:",
      Object.fromEntries(
        Object.entries(extInfo.address).map(([k, v]) => [k, v.toBase58()])
      )
    );

    const ammId = extInfo.address.ammId;

    // Save to pool.json
    fs.writeFileSync(
      "src/json/pool.json",
      JSON.stringify({ POOL_ID: ammId }, null, 2)
    );
    console.log("--poolId saved to pool.json:", ammId);
    return ammId;
  } catch (err) {
    console.log("error:", err);
  }
}
