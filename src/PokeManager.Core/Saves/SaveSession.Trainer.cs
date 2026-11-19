using PKHeX.Core;
using PokeManager.Core.Descriptions;
using PokeManager.Core.Localization;

namespace PokeManager.Core.Saves;

public sealed partial class SaveSession
{
    // ----- Trainer ----------------------------------------------------------------------------

    public TrainerDto GetTrainer()
    {
        lock (_sync)
        {
            var sixDigit = _sav.TrainerIDDisplayFormat == TrainerIDFormat.SixDigit;
            return new TrainerDto(
                _sav.OT,
                _sav.Gender,
                _sav.DisplayTID,
                _sav.DisplaySID,
                sixDigit ? 6 : 5,
                sixDigit ? 4 : 5,
                _sav.Money,
                _sav.MaxMoney,
                _sav.PlayedHours,
                _sav.PlayedMinutes,
                _sav.PlayedSeconds,
                _sav.Language,
                _filtered.Languages.FirstOrDefault(l => l.Value == _sav.Language)?.Text ?? "",
                _sav.MaxStringLengthTrainer);
        }
    }

    public TrainerDto UpdateTrainer(TrainerEdit edit)
    {
        lock (_sync)
        {
            if (edit.Name is { } name)
            {
                if (name.Trim().Length == 0 || name.Length > _sav.MaxStringLengthTrainer)
                    throw Fail("trainer.nameLength", _sav.MaxStringLengthTrainer);
                _sav.OT = name;
            }
            if (edit.Gender is { } gender)
                _sav.Gender = (byte)Math.Clamp(gender, 0, 1);

            var sixDigit = _sav.TrainerIDDisplayFormat == TrainerIDFormat.SixDigit;
            if (edit.Tid is { } tid)
            {
                var max = sixDigit ? 999_999 : ushort.MaxValue;
                if (tid < 0 || tid > max)
                    throw Fail("trainer.tidRange", max);
                _sav.DisplayTID = (uint)tid;
            }
            if (edit.Sid is { } sid)
            {
                var max = sixDigit ? 4294 : ushort.MaxValue;
                if (sid < 0 || sid > max)
                    throw Fail("trainer.sidRange", max);
                _sav.DisplaySID = (uint)sid;
            }
            if (edit.Money is { } money)
                _sav.Money = (uint)Math.Clamp(money, 0, _sav.MaxMoney);
            if (edit.PlayedHours is { } hours)
                _sav.PlayedHours = Math.Clamp(hours, 0, 999);
            if (edit.PlayedMinutes is { } minutes)
                _sav.PlayedMinutes = Math.Clamp(minutes, 0, 59);
            if (edit.PlayedSeconds is { } seconds)
                _sav.PlayedSeconds = Math.Clamp(seconds, 0, 59);

            Dirty = true;
            return GetTrainer();
        }
    }

    // ----- Inventory --------------------------------------------------------------------------

    public IReadOnlyList<PouchDto> GetInventory()
    {
        lock (_sync)
        {
            var bag = _sav.Inventory;
            return [.. bag.Pouches.Select(p => DescribePouch(bag, p))];
        }
    }

    /// <summary>Replaces the contents of one pouch. Items with a count of zero are dropped.</summary>
    public PouchDto SetPouch(string type, IReadOnlyList<ItemCount> items)
    {
        lock (_sync)
        {
            if (!Enum.TryParse<InventoryType>(type, ignoreCase: true, out var pouchType))
                throw Fail("pouch.unknown", type);
            var bag = _sav.Inventory;
            var pouch = bag.Pouches.FirstOrDefault(p => p.Type == pouchType)
                ?? throw Fail("pouch.missing", type);

            var wanted = items.Where(i => i.Item > 0 && i.Count > 0).ToList();
            if (wanted.GroupBy(i => i.Item).Any(g => g.Count() > 1))
                throw Fail("pouch.duplicates");
            if (wanted.Count > pouch.Items.Length)
                throw Fail("pouch.tooMany", pouch.Items.Length);
            foreach (var item in wanted)
            {
                if (item.Item > ushort.MaxValue || !pouch.CanContain((ushort)item.Item))
                    throw Fail("pouch.notBelong", ItemName(item.Item));
            }

            // Reuse the existing entries where possible so per-item flags (new, favourite...) survive.
            var existing = pouch.Items.Where(i => i.Index != 0).GroupBy(i => i.Index).ToDictionary(g => g.Key, g => g.First());
            for (var i = 0; i < pouch.Items.Length; i++)
            {
                if (i >= wanted.Count)
                {
                    pouch.Items[i] = pouch.GetEmpty(0, 0);
                    continue;
                }
                var count = Math.Clamp(wanted[i].Count, 1, Math.Max(bag.GetMaxCount(pouchType, wanted[i].Item), 1));
                if (existing.TryGetValue(wanted[i].Item, out var entry))
                    entry.Count = count;
                else
                    entry = pouch.GetEmpty(wanted[i].Item, count);
                pouch.Items[i] = entry;
            }

            bag.CopyTo(_sav);
            Dirty = true;

            var fresh = _sav.Inventory;
            return DescribePouch(fresh, fresh.Pouches.First(p => p.Type == pouchType));
        }
    }

    private PouchDto DescribePouch(PlayerBag bag, InventoryPouch pouch)
    {
        var version = _sav.Version;
        var items = pouch.Items
            .Where(i => i.Index != 0)
            .Select(i => new ItemSlot(
                i.Index, ItemName(i.Index), SpriteSources.ItemKey(i.Index),
                i.Count, Math.Max(bag.GetMaxCount(pouch.Type, i.Index), 1),
                DittobaseLinks.Item(version, i.Index),
                DescriptionCatalog.Item(i.Index, Language)))
            .ToList();

        var legal = new List<ItemOption>();
        foreach (var id in pouch.GetAllItems())
        {
            if (id == 0 || id > _sav.MaxItemID)
                continue;
            var name = ItemName(id);
            if (string.IsNullOrWhiteSpace(name))
                continue;
            legal.Add(new ItemOption(id, name, SpriteSources.ItemKey(id), Math.Max(bag.GetMaxCount(pouch.Type, id), 1), DittobaseLinks.Item(version, id), DescriptionCatalog.Item(id, Language)));
        }
        legal.Sort((a, b) => string.Compare(a.Name, b.Name, StringComparison.CurrentCultureIgnoreCase));

        return new PouchDto(pouch.Type.ToString(), PouchName(pouch.Type), pouch.Items.Length, items, legal);
    }

    private string PouchName(InventoryType type)
    {
        var key = $"pouch.{type}";
        return Texts.Keys.Contains(key) ? Texts.Get(key, Language) : type.ToString();
    }
}
