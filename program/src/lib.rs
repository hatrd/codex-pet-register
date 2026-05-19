use solana_program::{
    account_info::{next_account_info, AccountInfo},
    entrypoint,
    entrypoint::ProgramResult,
    msg,
    program::invoke_signed,
    program_error::ProgramError,
    program_pack::IsInitialized,
    pubkey::Pubkey,
    rent::Rent,
    system_instruction,
    sysvar::Sysvar,
};

const PET_SEED: &[u8] = b"pet";
const LIKE_SEED: &[u8] = b"like";
const STATUS_ACTIVE: u8 = 1;
const PET_RECORD_LEN: usize = 8 + 32 + 1 + 8 + 8 + 2 + 256 + 2 + 96;
const LIKE_RECORD_LEN: usize = 8 + 32 + 32 + 8 + 1;

entrypoint!(process_instruction);

#[derive(Debug)]
enum RegistryInstruction {
    RegisterPet {
        pet_id: String,
        manifest_url: String,
        manifest_hash: String,
    },
    LikePet {
        pet_id: String,
    },
    UnlikePet {
        pet_id: String,
    },
}

#[repr(u32)]
enum RegistryError {
    InvalidInstruction = 1,
    InvalidPetId = 2,
    InvalidManifestUrl = 3,
    InvalidManifestHash = 4,
    InvalidPda = 5,
    AlreadyInitialized = 6,
    NotInitialized = 7,
    AlreadyLiked = 8,
    NotLiked = 9,
}

impl From<RegistryError> for ProgramError {
    fn from(error: RegistryError) -> Self {
        ProgramError::Custom(error as u32)
    }
}

pub fn process_instruction(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    input: &[u8],
) -> ProgramResult {
    match unpack_instruction(input)? {
        RegistryInstruction::RegisterPet {
            pet_id,
            manifest_url,
            manifest_hash,
        } => process_register_pet(program_id, accounts, pet_id, manifest_url, manifest_hash),
        RegistryInstruction::LikePet { pet_id } => process_like_pet(program_id, accounts, pet_id),
        RegistryInstruction::UnlikePet { pet_id } => process_unlike_pet(program_id, accounts, pet_id),
    }
}

fn unpack_instruction(input: &[u8]) -> Result<RegistryInstruction, ProgramError> {
    let (tag, rest) = input
        .split_first()
        .ok_or(RegistryError::InvalidInstruction)?;

    let mut cursor = Cursor::new(rest);
    match tag {
        0 => Ok(RegistryInstruction::RegisterPet {
            pet_id: cursor.read_string(64, RegistryError::InvalidPetId)?,
            manifest_url: cursor.read_string(256, RegistryError::InvalidManifestUrl)?,
            manifest_hash: cursor.read_string(96, RegistryError::InvalidManifestHash)?,
        }),
        1 => Ok(RegistryInstruction::LikePet {
            pet_id: cursor.read_string(64, RegistryError::InvalidPetId)?,
        }),
        2 => Ok(RegistryInstruction::UnlikePet {
            pet_id: cursor.read_string(64, RegistryError::InvalidPetId)?,
        }),
        _ => Err(RegistryError::InvalidInstruction.into()),
    }
}

fn process_register_pet(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    pet_id: String,
    manifest_url: String,
    manifest_hash: String,
) -> ProgramResult {
    validate_pet_id(&pet_id)?;
    validate_manifest_url(&manifest_url)?;
    validate_manifest_hash(&manifest_hash)?;

    let account_info_iter = &mut accounts.iter();
    let creator = next_account_info(account_info_iter)?;
    let pet_record = next_account_info(account_info_iter)?;
    let system_program = next_account_info(account_info_iter)?;

    if !creator.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }

    let (expected_pda, bump) = pet_pda(program_id, &pet_id);
    if expected_pda != *pet_record.key {
        return Err(RegistryError::InvalidPda.into());
    }

    if pet_record.owner == program_id && !pet_record.data_is_empty() {
        let existing = PetRecord::unpack(&pet_record.data.borrow())?;
        if existing.is_initialized() {
            return Err(RegistryError::AlreadyInitialized.into());
        }
    }

    create_pda_account(
        creator,
        pet_record,
        system_program,
        program_id,
        PET_RECORD_LEN,
        &[PET_SEED, pet_id.as_bytes(), &[bump]],
    )?;

    let clock = solana_program::clock::Clock::get()?;
    let record = PetRecord {
        initialized: true,
        creator: *creator.key,
        status: STATUS_ACTIVE,
        created_at: clock.unix_timestamp,
        updated_at: clock.unix_timestamp,
        like_count: 0,
        manifest_url,
        manifest_hash,
    };
    record.pack(&mut pet_record.data.borrow_mut())?;

    msg!("codex-pet register {}", pet_id);
    Ok(())
}

fn process_like_pet(program_id: &Pubkey, accounts: &[AccountInfo], pet_id: String) -> ProgramResult {
    validate_pet_id(&pet_id)?;

    let account_info_iter = &mut accounts.iter();
    let liker = next_account_info(account_info_iter)?;
    let pet_record = next_account_info(account_info_iter)?;
    let like_record = next_account_info(account_info_iter)?;
    let system_program = next_account_info(account_info_iter)?;

    if !liker.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }

    assert_pet_pda(program_id, &pet_id, pet_record.key)?;
    let (expected_like_pda, bump) = like_pda(program_id, &pet_id, liker.key);
    if expected_like_pda != *like_record.key {
        return Err(RegistryError::InvalidPda.into());
    }

    let mut pet = PetRecord::unpack_initialized(&pet_record.data.borrow())?;
    if like_record.owner == program_id && !like_record.data_is_empty() {
        let existing = LikeRecord::unpack(&like_record.data.borrow())?;
        if existing.is_initialized() {
            return Err(RegistryError::AlreadyLiked.into());
        }
    }

    create_pda_account(
        liker,
        like_record,
        system_program,
        program_id,
        LIKE_RECORD_LEN,
        &[LIKE_SEED, pet_id.as_bytes(), liker.key.as_ref(), &[bump]],
    )?;

    let clock = solana_program::clock::Clock::get()?;
    let like = LikeRecord {
        initialized: true,
        pet: *pet_record.key,
        liker: *liker.key,
        created_at: clock.unix_timestamp,
    };
    like.pack(&mut like_record.data.borrow_mut())?;
    pet.like_count = pet.like_count.saturating_add(1);
    pet.updated_at = clock.unix_timestamp;
    pet.pack(&mut pet_record.data.borrow_mut())?;

    msg!("codex-pet like {}", pet_id);
    Ok(())
}

fn process_unlike_pet(program_id: &Pubkey, accounts: &[AccountInfo], pet_id: String) -> ProgramResult {
    validate_pet_id(&pet_id)?;

    let account_info_iter = &mut accounts.iter();
    let liker = next_account_info(account_info_iter)?;
    let pet_record = next_account_info(account_info_iter)?;
    let like_record = next_account_info(account_info_iter)?;

    if !liker.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }

    assert_pet_pda(program_id, &pet_id, pet_record.key)?;
    let (expected_like_pda, _) = like_pda(program_id, &pet_id, liker.key);
    if expected_like_pda != *like_record.key {
        return Err(RegistryError::InvalidPda.into());
    }

    let mut pet = PetRecord::unpack_initialized(&pet_record.data.borrow())?;
    let mut like = LikeRecord::unpack_initialized(&like_record.data.borrow())?;
    if like.pet != *pet_record.key || like.liker != *liker.key {
        return Err(RegistryError::InvalidPda.into());
    }

    like.initialized = false;
    like.pack(&mut like_record.data.borrow_mut())?;
    pet.like_count = pet.like_count.saturating_sub(1);
    pet.updated_at = solana_program::clock::Clock::get()?.unix_timestamp;
    pet.pack(&mut pet_record.data.borrow_mut())?;

    msg!("codex-pet unlike {}", pet_id);
    Ok(())
}

fn create_pda_account<'a>(
    payer: &AccountInfo<'a>,
    target: &AccountInfo<'a>,
    system_program: &AccountInfo<'a>,
    program_id: &Pubkey,
    space: usize,
    seeds: &[&[u8]],
) -> ProgramResult {
    let rent = Rent::get()?;
    let lamports = rent.minimum_balance(space);
    invoke_signed(
        &system_instruction::create_account(
            payer.key,
            target.key,
            lamports,
            space as u64,
            program_id,
        ),
        &[payer.clone(), target.clone(), system_program.clone()],
        &[seeds],
    )
}

fn pet_pda(program_id: &Pubkey, pet_id: &str) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[PET_SEED, pet_id.as_bytes()], program_id)
}

fn like_pda(program_id: &Pubkey, pet_id: &str, liker: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[LIKE_SEED, pet_id.as_bytes(), liker.as_ref()], program_id)
}

fn assert_pet_pda(program_id: &Pubkey, pet_id: &str, actual: &Pubkey) -> ProgramResult {
    let (expected, _) = pet_pda(program_id, pet_id);
    if expected != *actual {
        return Err(RegistryError::InvalidPda.into());
    }
    Ok(())
}

fn validate_pet_id(value: &str) -> ProgramResult {
    if value.is_empty() || value.len() > 64 {
        return Err(RegistryError::InvalidPetId.into());
    }
    if !value
        .bytes()
        .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-' || byte == b'_')
    {
        return Err(RegistryError::InvalidPetId.into());
    }
    Ok(())
}

fn validate_manifest_url(value: &str) -> ProgramResult {
    if value.is_empty() || value.len() > 256 || !value.starts_with("https://") {
        return Err(RegistryError::InvalidManifestUrl.into());
    }
    Ok(())
}

fn validate_manifest_hash(value: &str) -> ProgramResult {
    if value.len() != 71 || !value.starts_with("sha256:") {
        return Err(RegistryError::InvalidManifestHash.into());
    }
    if !value[7..].bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(RegistryError::InvalidManifestHash.into());
    }
    Ok(())
}

struct Cursor<'a> {
    bytes: &'a [u8],
    offset: usize,
}

impl<'a> Cursor<'a> {
    fn new(bytes: &'a [u8]) -> Self {
        Self { bytes, offset: 0 }
    }

    fn read_string(&mut self, max_len: usize, error: RegistryError) -> Result<String, ProgramError> {
        if self.offset + 2 > self.bytes.len() {
            return Err(error.into());
        }
        let len = u16::from_le_bytes([self.bytes[self.offset], self.bytes[self.offset + 1]]) as usize;
        self.offset += 2;
        if len == 0 || len > max_len || self.offset + len > self.bytes.len() {
            return Err(error.into());
        }
        let value = core::str::from_utf8(&self.bytes[self.offset..self.offset + len])
            .map_err(|_| ProgramError::from(error))?
            .to_string();
        self.offset += len;
        Ok(value)
    }
}

#[derive(Clone, Debug)]
struct PetRecord {
    initialized: bool,
    creator: Pubkey,
    status: u8,
    created_at: i64,
    updated_at: i64,
    like_count: u16,
    manifest_url: String,
    manifest_hash: String,
}

impl IsInitialized for PetRecord {
    fn is_initialized(&self) -> bool {
        self.initialized
    }
}

impl PetRecord {
    fn unpack_initialized(input: &[u8]) -> Result<Self, ProgramError> {
        let record = Self::unpack(input)?;
        if !record.is_initialized() {
            return Err(RegistryError::NotInitialized.into());
        }
        Ok(record)
    }

    fn unpack(input: &[u8]) -> Result<Self, ProgramError> {
        if input.len() < PET_RECORD_LEN {
            return Err(ProgramError::InvalidAccountData);
        }
        let mut offset = 0;
        let initialized = read_bool(input, &mut offset)?;
        let creator = read_pubkey(input, &mut offset)?;
        let status = read_u8(input, &mut offset)?;
        let created_at = read_i64(input, &mut offset)?;
        let updated_at = read_i64(input, &mut offset)?;
        let like_count = read_u16(input, &mut offset)?;
        let manifest_url = read_fixed_string(input, &mut offset, 256)?;
        let manifest_hash = read_fixed_string(input, &mut offset, 96)?;
        Ok(Self {
            initialized,
            creator,
            status,
            created_at,
            updated_at,
            like_count,
            manifest_url,
            manifest_hash,
        })
    }

    fn pack(&self, output: &mut [u8]) -> ProgramResult {
        if output.len() < PET_RECORD_LEN {
            return Err(ProgramError::AccountDataTooSmall);
        }
        output.fill(0);
        let mut offset = 0;
        write_bool(output, &mut offset, self.initialized)?;
        write_pubkey(output, &mut offset, &self.creator)?;
        write_u8(output, &mut offset, self.status)?;
        write_i64(output, &mut offset, self.created_at)?;
        write_i64(output, &mut offset, self.updated_at)?;
        write_u16(output, &mut offset, self.like_count)?;
        write_fixed_string(output, &mut offset, &self.manifest_url, 256)?;
        write_fixed_string(output, &mut offset, &self.manifest_hash, 96)?;
        Ok(())
    }
}

#[derive(Clone, Debug)]
struct LikeRecord {
    initialized: bool,
    pet: Pubkey,
    liker: Pubkey,
    created_at: i64,
}

impl IsInitialized for LikeRecord {
    fn is_initialized(&self) -> bool {
        self.initialized
    }
}

impl LikeRecord {
    fn unpack_initialized(input: &[u8]) -> Result<Self, ProgramError> {
        let record = Self::unpack(input)?;
        if !record.is_initialized() {
            return Err(RegistryError::NotLiked.into());
        }
        Ok(record)
    }

    fn unpack(input: &[u8]) -> Result<Self, ProgramError> {
        if input.len() < LIKE_RECORD_LEN {
            return Err(ProgramError::InvalidAccountData);
        }
        let mut offset = 0;
        Ok(Self {
            initialized: read_bool(input, &mut offset)?,
            pet: read_pubkey(input, &mut offset)?,
            liker: read_pubkey(input, &mut offset)?,
            created_at: read_i64(input, &mut offset)?,
        })
    }

    fn pack(&self, output: &mut [u8]) -> ProgramResult {
        if output.len() < LIKE_RECORD_LEN {
            return Err(ProgramError::AccountDataTooSmall);
        }
        output.fill(0);
        let mut offset = 0;
        write_bool(output, &mut offset, self.initialized)?;
        write_pubkey(output, &mut offset, &self.pet)?;
        write_pubkey(output, &mut offset, &self.liker)?;
        write_i64(output, &mut offset, self.created_at)?;
        Ok(())
    }
}

fn read_bool(input: &[u8], offset: &mut usize) -> Result<bool, ProgramError> {
    Ok(read_u8(input, offset)? != 0)
}

fn read_u8(input: &[u8], offset: &mut usize) -> Result<u8, ProgramError> {
    if *offset + 1 > input.len() {
        return Err(ProgramError::InvalidAccountData);
    }
    let value = input[*offset];
    *offset += 1;
    Ok(value)
}

fn read_u16(input: &[u8], offset: &mut usize) -> Result<u16, ProgramError> {
    if *offset + 2 > input.len() {
        return Err(ProgramError::InvalidAccountData);
    }
    let value = u16::from_le_bytes([input[*offset], input[*offset + 1]]);
    *offset += 2;
    Ok(value)
}

fn read_i64(input: &[u8], offset: &mut usize) -> Result<i64, ProgramError> {
    if *offset + 8 > input.len() {
        return Err(ProgramError::InvalidAccountData);
    }
    let value = i64::from_le_bytes(input[*offset..*offset + 8].try_into().unwrap());
    *offset += 8;
    Ok(value)
}

fn read_pubkey(input: &[u8], offset: &mut usize) -> Result<Pubkey, ProgramError> {
    if *offset + 32 > input.len() {
        return Err(ProgramError::InvalidAccountData);
    }
    let value = Pubkey::new_from_array(input[*offset..*offset + 32].try_into().unwrap());
    *offset += 32;
    Ok(value)
}

fn read_fixed_string(input: &[u8], offset: &mut usize, max_len: usize) -> Result<String, ProgramError> {
    let len = read_u16(input, offset)? as usize;
    if len > max_len || *offset + max_len > input.len() {
        return Err(ProgramError::InvalidAccountData);
    }
    let value = core::str::from_utf8(&input[*offset..*offset + len])
        .map_err(|_| ProgramError::InvalidAccountData)?
        .to_string();
    *offset += max_len;
    Ok(value)
}

fn write_bool(output: &mut [u8], offset: &mut usize, value: bool) -> ProgramResult {
    write_u8(output, offset, u8::from(value))
}

fn write_u8(output: &mut [u8], offset: &mut usize, value: u8) -> ProgramResult {
    if *offset + 1 > output.len() {
        return Err(ProgramError::AccountDataTooSmall);
    }
    output[*offset] = value;
    *offset += 1;
    Ok(())
}

fn write_u16(output: &mut [u8], offset: &mut usize, value: u16) -> ProgramResult {
    if *offset + 2 > output.len() {
        return Err(ProgramError::AccountDataTooSmall);
    }
    output[*offset..*offset + 2].copy_from_slice(&value.to_le_bytes());
    *offset += 2;
    Ok(())
}

fn write_i64(output: &mut [u8], offset: &mut usize, value: i64) -> ProgramResult {
    if *offset + 8 > output.len() {
        return Err(ProgramError::AccountDataTooSmall);
    }
    output[*offset..*offset + 8].copy_from_slice(&value.to_le_bytes());
    *offset += 8;
    Ok(())
}

fn write_pubkey(output: &mut [u8], offset: &mut usize, value: &Pubkey) -> ProgramResult {
    if *offset + 32 > output.len() {
        return Err(ProgramError::AccountDataTooSmall);
    }
    output[*offset..*offset + 32].copy_from_slice(value.as_ref());
    *offset += 32;
    Ok(())
}

fn write_fixed_string(output: &mut [u8], offset: &mut usize, value: &str, max_len: usize) -> ProgramResult {
    let bytes = value.as_bytes();
    if bytes.len() > max_len {
        return Err(ProgramError::AccountDataTooSmall);
    }
    write_u16(output, offset, bytes.len() as u16)?;
    if *offset + max_len > output.len() {
        return Err(ProgramError::AccountDataTooSmall);
    }
    output[*offset..*offset + bytes.len()].copy_from_slice(bytes);
    *offset += max_len;
    Ok(())
}
