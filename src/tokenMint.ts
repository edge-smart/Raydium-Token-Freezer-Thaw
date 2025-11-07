import {
  Connection,
  Keypair,
  PublicKey,
  clusterApiUrl,
  Transaction,
  SystemProgram,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  getMinimumBalanceForRentExemptMint,
  MintLayout,
  TOKEN_PROGRAM_ID,
  createInitializeMintInstruction,
  createAssociatedTokenAccountInstruction,
  createMintToInstruction,
} from "@solana/spl-token";
import {
  createCreateMetadataAccountV3Instruction,
  PROGRAM_ID as METADATA_PROGRAM_ID,
} from "@metaplex-foundation/mpl-token-metadata";
import fs from "fs";
import bs58 from "bs58";
import { DEVNET, MINT_AMOUNT } from "./constant/constant";

const cluster = DEVNET;

//============== token mint==============
export async function tokenMint() {
  try {
    console.log(
      "-----------------------------------------------token minting--------------------------------------------"
    );
    const wallet = JSON.parse(fs.readFileSync("wallet.json", "utf-8"));
    const wallet_private_key = wallet.PRIVATE_KEY;
    const owner = Keypair.fromSecretKey(bs58.decode(wallet_private_key));

    const connection = new Connection(clusterApiUrl(cluster), {
      commitment: "confirmed",
    });
    const mint = Keypair.generate();

    const ata = getAssociatedTokenAddressSync(
      mint.publicKey,
      owner.publicKey,
      true
    );

    const mintLamports = await getMinimumBalanceForRentExemptMint(connection);

    const metadataPDA = PublicKey.findProgramAddressSync(
      [
        Buffer.from("metadata"),
        METADATA_PROGRAM_ID.toBuffer(),
        mint.publicKey.toBuffer(),
      ],

      METADATA_PROGRAM_ID
    )[0];
    const transaction = new Transaction().add(
      SystemProgram.createAccount({
        fromPubkey: owner.publicKey,
        newAccountPubkey: mint.publicKey,
        space: MintLayout.span,
        lamports: mintLamports,
        programId: TOKEN_PROGRAM_ID,
      }),
      createInitializeMintInstruction(
        mint.publicKey,
        6,
        owner.publicKey,
        owner.publicKey
      ),
      createCreateMetadataAccountV3Instruction(
        {
          metadata: metadataPDA,
          mint: mint.publicKey,
          mintAuthority: owner.publicKey,
          payer: owner.publicKey,
          updateAuthority: owner.publicKey,
        },
        {
          createMetadataAccountArgsV3: {
            data: {
              name: "FINAL",
              symbol: "OK",
              uri: "https://gateway.pinata.cloud/ipfs/bafkreibl75i3mlebgtnptlc3n6kjwjj7kdhy5zgvut26w77q6hgurlzwom",
              sellerFeeBasisPoints: 0,
              creators: null,
              collection: null,
              uses: null,
            },
            isMutable: false,
            collectionDetails: null,
          },
        }
      ),
      createAssociatedTokenAccountInstruction(
        owner.publicKey,
        ata,
        owner.publicKey,
        mint.publicKey
      ),
      createMintToInstruction(
        mint.publicKey,
        ata,
        owner.publicKey,
        MINT_AMOUNT * 1e6
      )
    );
    transaction.feePayer = owner.publicKey;
    const { blockhash } = await connection.getLatestBlockhash();
    transaction.recentBlockhash = blockhash;

    transaction.sign(mint, owner);

    const txid = await connection.sendRawTransaction(transaction.serialize());
    await connection.confirmTransaction(txid, "confirmed");

    console.log("--Success! Tx signature:", txid);
    console.log("--Mint address:", mint.publicKey.toBase58());
    console.log("--ATA address:", ata.toBase58());
    console.log(
      "----------------------------------------- SPL Token is minted-------------------------------------"
    );

    // Save to mint.json
    fs.writeFileSync(
      "src/json/mint.json",
      JSON.stringify({ MINT: mint.publicKey }, null, 2)
    );
    console.log("--Mint address is saved to mint.json");
    return mint.publicKey;
  } catch (err) {
    console.log("Mint failed:", err);
  }
}
