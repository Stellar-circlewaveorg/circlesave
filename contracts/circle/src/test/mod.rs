extern crate std;

mod forming;
mod guarantee;
mod limits;
mod settlement;

use crate::{CircleContract, CircleContractClient, CircleStatus, MemberStatus};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Bytes, BytesN, Env, Vec,
};

/// 1 unit with 7 decimals.
pub const UNIT: i128 = 10_000_000;
pub const C: i128 = 10 * UNIT;
pub const HOUR: u64 = 3_600;
pub const DAY: u64 = 86_400;

pub struct Setup<'a> {
    pub env: Env,
    pub client: CircleContractClient<'a>,
    pub token: TokenClient<'a>,
    pub sac: StellarAssetClient<'a>,
    pub contract: Address,
}

pub fn secret(env: &Env) -> Bytes {
    Bytes::from_slice(env, b"correct horse battery staple")
}

pub fn invite_hash(env: &Env) -> BytesN<32> {
    env.crypto().sha256(&secret(env)).to_bytes()
}

impl<'a> Setup<'a> {
    pub fn new() -> Self {
        Self::build(None)
    }

    /// Use the compiled contract instead of the native one, so that resource
    /// measurements include the Wasm VM.
    pub fn with_wasm(wasm: &[u8]) -> Self {
        Self::build(Some(wasm))
    }

    fn build(wasm: Option<&[u8]>) -> Self {
        // Same as Env::default() (mainnet resource limits enforced), without
        // writing a snapshot file for every test.
        let env = Env::new_with_config(soroban_sdk::testutils::EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.mock_all_auths();
        env.ledger().set_timestamp(1_800_000_000);
        let issuer = Address::generate(&env);
        let asset = env.register_stellar_asset_contract_v2(issuer);
        // Like real USDC, the issuer can freeze an account; tests use this
        // to make a payout fail.
        asset
            .issuer()
            .set_flag(soroban_sdk::testutils::IssuerFlags::RevocableFlag);
        let token = TokenClient::new(&env, &asset.address());
        let sac = StellarAssetClient::new(&env, &asset.address());
        let contract = match wasm {
            Some(bytes) => env.register(bytes, ()),
            None => env.register(CircleContract, ()),
        };
        let client = CircleContractClient::new(&env, &contract);
        Setup {
            env,
            client,
            token,
            sac,
            contract,
        }
    }

    pub fn funded(&self, amount: i128) -> Address {
        let a = Address::generate(&self.env);
        if amount > 0 {
            self.sac.mint(&a, &amount);
        }
        a
    }

    pub fn balance(&self, a: &Address) -> i128 {
        self.token.balance(a)
    }

    pub fn now(&self) -> u64 {
        self.env.ledger().timestamp()
    }

    pub fn advance(&self, secs: u64) {
        let t = self.now() + secs;
        self.env.ledger().set_timestamp(t);
    }

    /// Create a circle with `collaterals.len()` members, each funded with
    /// `funds` plus their collateral, all joined and confirmed, but not started.
    pub fn forming_full(&self, collaterals: &[i128], funds: i128) -> (u64, std::vec::Vec<Address>) {
        let size = collaterals.len() as u32;
        let org = self.funded(funds + collaterals[0]);
        let id = self.client.create(
            &org,
            &self.token.address,
            &C,
            &HOUR,
            &size,
            &invite_hash(&self.env),
        );
        if collaterals[0] > 0 {
            self.client.add_collateral(&org, &id, &collaterals[0]);
        }
        let mut members = std::vec![org];
        for col in &collaterals[1..] {
            let m = self.funded(funds + col);
            self.client.join(&m, &id, &secret(&self.env), col);
            members.push(m);
        }
        self.confirm_all(id, &members);
        (id, members)
    }

    pub fn confirm_all(&self, id: u64, members: &[Address]) {
        let h = self.client.terms_hash(&id);
        for m in members {
            self.client.confirm(m, &id, &h);
        }
    }

    /// A started circle. Members are in join order, which is also payout order.
    pub fn active(&self, collaterals: &[i128], funds: i128) -> (u64, std::vec::Vec<Address>) {
        let (id, members) = self.forming_full(collaterals, funds);
        self.client.start(&id);
        (id, members)
    }

    /// Everyone except `skip` pays; then settle after the deadline if needed.
    pub fn round_with_missing(&self, id: u64, members: &[Address], skip: &[usize]) {
        let circle = self.client.get_circle(&id);
        for (i, m) in members.iter().enumerate() {
            if skip.contains(&i) {
                continue;
            }
            let mem = circle.members.get(i as u32).unwrap();
            if mem.status == MemberStatus::Active {
                self.client.contribute(m, &id);
            }
        }
        let after = self.client.get_circle(&id);
        if after.status == CircleStatus::Active && after.round == circle.round {
            let wait = after.round_deadline - self.now() + 1;
            self.advance(wait);
            self.client.settle(&id);
        }
    }

    pub fn member(&self, id: u64, i: u32) -> crate::Member {
        self.client.get_circle(&id).members.get(i).unwrap()
    }

    /// The accounting rule: the contract holds exactly what it owes.
    pub fn assert_books_balance(&self) {
        let mut owed: i128 = 0;
        let count = self.client.circle_count();
        for id in 1..=count {
            let c = self.client.get_circle(&id);
            if c.token != self.token.address {
                continue;
            }
            for m in c.members.iter() {
                owed += m.collateral + m.claimable;
                if m.paid_this_round {
                    owed += c.contribution;
                }
            }
        }
        assert_eq!(
            self.balance(&self.contract),
            owed,
            "contract balance must equal what it owes"
        );
    }
}

pub fn addrs(env: &Env, list: &[Address]) -> Vec<Address> {
    let mut v = Vec::new(env);
    for a in list {
        v.push_back(a.clone());
    }
    v
}

/// The host error a contract panic with `e` produces.
pub fn code(e: crate::Error) -> soroban_sdk::Error {
    soroban_sdk::Error::from_contract_error(e as u32)
}
