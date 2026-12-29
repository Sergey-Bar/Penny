//! Thin installer + launcher library (ADR 0010).
//!
//! The launcher verifies a signed `update-manifest.json` before trusting any field, builds GitHub
//! download URLs only from the manifest `tag` and validated file names, verifies size/SHA-256 before
//! extraction, extracts into staging with path/symlink safety, swaps `state.json` atomically and
//! rolls back to the previous set only when the database schema still allows it.

pub mod app;
pub mod archive;
pub mod control;
pub mod install;
pub mod manifest;
pub mod paths;
pub mod self_update;
pub mod state;
pub mod uninstall;
pub mod update;
#[cfg(feature = "gui")]
pub mod wizard;
