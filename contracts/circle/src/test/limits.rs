//! The largest circle (20 members) must run within network resource limits.
//!
//! `Env` enforces Mainnet limits on every call, so any call over a limit
//! fails the test. The `#[ignore]`d variant measures the compiled Wasm (VM
//! costs included) and prints the numbers recorded in docs/LIMITS.md:
//!
//! ```sh
//! stellar contract build
//! cargo test --package circlesave-circle wasm_limits -- --ignored --nocapture
//! ```

use super::*;
use soroban_sdk::testutils::cost_estimate::NetworkInvocationResourceLimits;
use soroban_sdk::testutils::cost_estimate::{InvocationResourceLimits, InvocationResources};
use std::collections::BTreeMap;
use std::string::{String, ToString};

const WASM_PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../target/wasm32v1-none/release/circlesave_circle.wasm"
);

#[derive(Default, Clone, Copy)]
struct Peak {
    instructions: i64,
    mem_bytes: i64,
    entries: u32,
    write_bytes: u32,
    events_bytes: u32,
}

struct Meter<'a> {
    s: &'a Setup<'a>,
    peaks: BTreeMap<String, Peak>,
}

impl<'a> Meter<'a> {
    fn record(&mut self, label: &str) {
        let r: InvocationResources = self.s.env.cost_estimate().resources();
        let p = self.peaks.entry(label.to_string()).or_default();
        p.instructions = p.instructions.max(r.instructions);
        p.mem_bytes = p.mem_bytes.max(r.mem_bytes);
        p.entries = p
            .entries
            .max(r.disk_read_entries + r.memory_read_entries + r.write_entries);
        p.write_bytes = p.write_bytes.max(r.write_bytes);
        p.events_bytes = p.events_bytes.max(r.contract_events_size_bytes);
    }

    fn print(&self) {
        let l = InvocationResourceLimits::mainnet();
        std::println!(
            "| call | CPU instructions | memory bytes | ledger entries | write bytes | event bytes |"
        );
        std::println!("|---|---:|---:|---:|---:|---:|");
        for (k, p) in &self.peaks {
            std::println!(
                "| `{k}` | {} | {} | {} | {} | {} |",
                p.instructions,
                p.mem_bytes,
                p.entries,
                p.write_bytes,
                p.events_bytes
            );
        }
        std::println!(
            "| **Mainnet limit** | {} | {} | {} | {} | {} |",
            l.instructions,
            l.mem_bytes,
            l.ledger_entries,
            l.write_bytes,
            l.contract_events_size_bytes
        );
        for (k, p) in &self.peaks {
            assert!(
                p.instructions < l.instructions / 2,
                "{k} uses over half the CPU limit"
            );
            assert!(
                p.write_bytes < l.write_bytes / 2,
                "{k} uses over half the write limit"
            );
            assert!(
                p.events_bytes < l.contract_events_size_bytes / 2,
                "{k} uses over half the event size limit"
            );
        }
    }
}

/// Run the most expensive paths a 20-member circle can take and record the peak of each call.
fn largest_circle<'a>(s: &'a Setup<'a>) -> Meter<'a> {
    let mut m = Meter {
        s,
        peaks: BTreeMap::new(),
    };
    let funds = 1_000 * C;

    // Circle A: everyone pays every round, so each round's final payment settles it.
    let org = s.funded(funds);
    let id = s
        .client
        .create(&org, &s.token.address, &C, &HOUR, &20, &invite_hash(&s.env));
    m.record("create");
    let mut members = std::vec![org];
    for _ in 1..20 {
        let a = s.funded(funds + C);
        s.client.join(&a, &id, &secret(&s.env), &C);
        m.record("join (with collateral)");
        members.push(a);
    }
    let reversed: std::vec::Vec<Address> = members.iter().rev().cloned().collect();
    s.client.set_order(&id, &addrs(&s.env, &reversed));
    m.record("set_order");
    s.client.set_order(&id, &addrs(&s.env, &members));
    let h = s.client.terms_hash(&id);
    for a in &members {
        s.client.confirm(a, &id, &h);
        m.record("confirm");
    }
    s.client.start(&id);
    m.record("start");
    for _round in 0..20 {
        for (i, a) in members.iter().enumerate() {
            s.client.contribute(a, &id);
            m.record(if i == 19 {
                "contribute (last payment, settles)"
            } else {
                "contribute"
            });
        }
    }
    assert_eq!(s.client.get_circle(&id).status, CircleStatus::Completed);
    s.client.get_circle(&id);
    m.record("get_circle");
    s.client.get_history(&id);
    m.record("get_history");
    for a in &members {
        s.client.claim(a, &id);
        m.record("claim");
    }

    // Circle B: nobody but the organiser pays. Round 1 covers 19 members from
    // collateral; later rounds remove members, which emits the most events.
    let (id, members) = s.active(&[0; 20].map(|_| C * 2), funds);
    for _round in 0..20 {
        let c = s.client.get_circle(&id);
        if c.status != CircleStatus::Active {
            break;
        }
        s.client.contribute(&members[0], &id);
        s.advance(HOUR + 1);
        s.client.settle(&id);
        m.record("settle (after deadline, many missed)");
    }
    s.assert_books_balance();
    m
}

#[test]
fn largest_circle_runs_within_limits() {
    let s = Setup::new();
    largest_circle(&s);
}

#[test]
#[ignore = "needs the release Wasm: run `stellar contract build` first"]
fn wasm_limits() {
    let wasm = std::fs::read(WASM_PATH)
        .unwrap_or_else(|_| panic!("build the contract first: {WASM_PATH} not found"));
    let s = Setup::with_wasm(&wasm);
    std::println!("Wasm size: {} bytes", wasm.len());
    largest_circle(&s).print();
}
