using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public record CashOutEntry
(
    [Required] Guid? PlayerId,
    [Required, Range(typeof(decimal), "0", "1000000"), Cents] decimal? Amount
);
